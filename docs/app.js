"use strict";

const notebook = window.protocolNotebook;

function create(tag, className = "", text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function link(text, url) {
  const anchor = create("a", "", text);
  anchor.href = url;
  return anchor;
}

if (notebook) {
  setupCatalog(notebook.groups);
  setupScenarios(notebook.scenarios);
  setupStudy(notebook.glossary, notebook.quiz);
} else {
  const fallback = link("Открыть учебный блокнот", "https://github.com/dinaraziyatdinova/protocol-explorer-notes");
  document.querySelector("#catalog-content").replaceChildren(fallback);
  document.querySelector("#scenario-panel").textContent = "Не удалось загрузить сценарии. Они доступны в учебном блокноте.";
}

function setupCatalog(groups) {
  const controls = document.querySelector(".catalog-controls");
  const search = document.querySelector("#topic-search");
  const filter = document.querySelector("#group-filter");
  const counter = document.querySelector("#result-count");
  const catalog = document.querySelector("#catalog-content");
  const topics = new Map(groups.flatMap(group => group.topics.map(topic => [topic.id, topic])));

  groups.forEach(group => {
    const option = create("option", "", group.title);
    option.value = group.id;
    filter.append(option);
  });
  controls.hidden = false;
  counter.hidden = false;

  function render() {
    const words = normalize(search.value).split(" ").filter(Boolean);
    const currentGroup = filter.value;
    const sections = [];
    let total = 0;
    for (const group of groups) {
      if (currentGroup && currentGroup !== group.id) continue;
      const visible = group.topics.filter(topic => {
        const haystack = normalize([topic.name, topic.purpose, topic.detail, group.title].join(" "));
        return words.every(word => haystack.includes(word));
      });
      if (!visible.length) continue;
      const isOpen = sections.length === 0 || Boolean(currentGroup) || words.length > 0;
      sections.push(renderGroup(group, visible, topics, isOpen));
      total += visible.length;
    }

    counter.textContent = `Найдено тем: ${total} из ${topics.size}`;
    catalog.replaceChildren(...sections);
    if (total === 0) {
      const empty = create("div", "empty");
      const reset = create("button", "button", "Сбросить фильтры");
      reset.type = "button";
      reset.addEventListener("click", () => {
        search.value = "";
        filter.value = "";
        render();
        search.focus();
      });
      empty.append(create("p", "", "Подходящих тем нет. Попробуйте другое слово или выберите другой раздел."), reset);
      catalog.append(empty);
    }
  }

  function reveal(id, focus = false) {
    if (!id.startsWith("protocol-") || !topics.has(id.slice(9))) return;
    if (!document.getElementById(id)) {
      search.value = "";
      filter.value = "";
      render();
    }
    const topic = document.getElementById(id);
    topic.closest(".catalog-group").open = true;
    topic.open = true;
    requestAnimationFrame(() => {
      topic.scrollIntoView({block: "start"});
      if (focus) topic.firstElementChild.focus({preventScroll: true});
    });
  }

  search.addEventListener("input", render);
  filter.addEventListener("change", render);
  window.addEventListener("hashchange", () => reveal(location.hash.slice(1)));
  document.addEventListener("click", event => {
    const anchor = event.target.closest('a[href^="#protocol-"]');
    if (!anchor || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    reveal(anchor.hash.slice(1), true);
  });
  render();
  reveal(location.hash.slice(1));
}

function normalize(text) {
  return text.toLocaleLowerCase("ru").replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function renderGroup(group, visible, topics, isOpen) {
  const section = create("details", "catalog-group");
  const summary = create("summary");
  const body = create("div", "group-body");
  const list = create("div", "topic-list");
  section.open = isOpen;
  summary.append(create("span", "group-title", group.title), create("span", "group-count", `${visible.length} / ${group.topics.length}`));
  if (group.intro) body.append(create("p", "group-intro", group.intro));
  list.append(...visible.map(topic => renderTopic(topic, topics)));
  body.append(list);
  if (group.conclusion) body.append(create("p", "group-conclusion", group.conclusion));
  if (group.sources.length) {
    const sources = create("div", "source-list");
    sources.append(create("span", "", "Источники"), ...group.sources.map(source => link(source.label, source.url)));
    body.append(sources);
  }
  section.append(summary, body);
  return section;
}

function renderTopic(topic, topics) {
  const details = create("details", "topic");
  details.id = `protocol-${topic.id}`;
  const summary = create("summary");
  summary.append(create("span", "topic-title", topic.name), create("span", "topic-purpose", topic.purpose));
  const content = create("div", "topic-content");
  content.append(create("p", "", topic.detail));
  const related = topic.related.map(id => topics.get(id)).filter(Boolean);
  if (related.length) {
    const links = create("div", "topic-related");
    links.append(create("span", "", "Связанные темы"), ...related.map(item => link(item.name, `#protocol-${item.id}`)));
    content.append(links);
  }
  details.append(summary, content);
  return details;
}

function setupScenarios(scenarios) {
  const panel = document.querySelector("#scenario-panel");
  const shell = create("div", "scenario-shell");
  const modeBar = create("div", "scenario-modes");
  modeBar.setAttribute("role", "group");
  modeBar.setAttribute("aria-label", "Выбор сценария");
  const reading = create("div", "scenario-reading");
  const summary = create("p", "scenario-summary");
  const status = create("div");
  status.setAttribute("aria-live", "polite");
  status.setAttribute("aria-atomic", "true");
  const count = create("p", "scenario-step-count");
  const title = create("h3");
  const explanation = create("p");
  status.append(count, title, explanation);
  const controls = create("div", "scenario-controls");
  const previous = create("button", "button", "← Назад");
  const next = create("button", "button button-primary", "Дальше →");
  previous.type = "button";
  next.type = "button";
  controls.append(previous, next);
  reading.append(summary, status, controls);

  const wire = create("div", "blueprint scenario-wire");
  const endpoints = create("div", "scenario-endpoints");
  const from = create("span", "scenario-peer");
  const arrow = create("span", "scenario-arrow", "→");
  arrow.setAttribute("aria-label", "передаёт данные узлу");
  const to = create("span", "scenario-peer");
  const packet = create("code", "scenario-packet");
  endpoints.append(from, arrow, to);
  wire.append(create("p", "blueprint-caption", "Сообщение в сети"), endpoints, packet);
  shell.append(modeBar, reading, wire);
  panel.replaceChildren(shell);

  let scenario = scenarios[0];
  let index = 0;
  const modes = new Map(scenarios.map(item => {
    const button = create("button", "", item.title);
    button.type = "button";
    button.addEventListener("click", () => selectMode(item.id));
    modeBar.append(button);
    return [item.id, button];
  }));

  function render() {
    const step = scenario.steps[index];
    summary.textContent = scenario.summary;
    count.textContent = `Шаг ${index + 1} из ${scenario.steps.length}`;
    title.textContent = step.title;
    explanation.textContent = step.body;
    from.textContent = step.from;
    to.textContent = step.to;
    packet.textContent = step.wire;
    previous.disabled = index === 0;
    next.disabled = index + 1 === scenario.steps.length;
  }

  function selectMode(id) {
    const selected = scenarios.find(item => item.id === id);
    if (!selected) return;
    scenario = selected;
    index = 0;
    for (const [mode, button] of modes) {
      button.setAttribute("aria-pressed", String(mode === id));
    }
    render();
  }

  previous.addEventListener("click", () => {
    index--;
    render();
    if (previous.disabled) next.focus({preventScroll: true});
  });
  next.addEventListener("click", () => {
    index++;
    render();
    if (next.disabled) previous.focus({preventScroll: true});
  });
  document.querySelectorAll("[data-scenario]").forEach(anchor => {
    anchor.addEventListener("click", () => selectMode(anchor.dataset.scenario));
  });
  selectMode(scenario.id);
}

function setupStudy(glossary, quiz) {
  document.querySelector("#glossary-terms").replaceChildren(...glossary.map(item => {
    const row = create("div");
    row.append(create("dt", "", item.term), create("dd", "", item.definition));
    return row;
  }));
  document.querySelector("#quiz-questions").replaceChildren(...quiz.map(item => {
    const details = create("details");
    details.append(create("summary", "", item.question), create("p", "", item.answer));
    return details;
  }));
}
