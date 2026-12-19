import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8').replace(/\r\n/g, '\n');
const plain = (markdown) => markdown
  .replace(/\s*\[[^\]]+\]\((?!https?:)[^)]+\)\.?/g, '')
  .replace(/\s*·\s*$/, '')
  .replaceAll('**', '')
  .replaceAll('`', '')
  .trim();

const groupsByFile = [
  ['access', '01-access'],
  ['routing', '02-routing'],
  ['services', '03-services'],
  ['web', '04-web'],
  ['media', '05-media'],
  ['applications', '06-applications'],
  ['intermediaries', '07-intermediaries'],
];

const related = {
  ethernet: ['ip', 'dhcp'], pppoe: ['ethernet', 'ip'],
  wifi: ['wpa3', 'radius', 'dhcp'], wpa3: ['wifi', 'radius'],
  radius: ['wifi', 'tls'], 'captive-portal': ['wifi', 'dhcp', 'http'],
  dhcp: ['wifi', 'ip', 'dns'], ip: ['ethernet', 'ipv6', 'bgp', 'icmp'],
  ipv6: ['ip', 'icmp', 'dns'], bgp: ['ip', 'tcp'], icmp: ['ip', 'ipv6'],
  igmp: ['ip', 'rtsp'], dns: ['doh', 'dnssec', 'https', 'smtp'],
  doh: ['dns', 'https', 'dnssec'], dnssec: ['dns', 'doh'],
  ntp: ['udp', 'tls'], tcp: ['ip', 'udp', 'tls'], udp: ['ip', 'tcp', 'quic'],
  quic: ['udp', 'tls', 'https'], tls: ['tcp', 'https', 'quic'],
  http: ['tcp', 'https', 'websocket'], https: ['http', 'dns', 'tls', 'quic'],
  websocket: ['http', 'https', 'webrtc'], webrtc: ['websocket', 'udp', 'sip'],
  sip: ['webrtc', 'udp'], rtsp: ['rtmp', 'igmp'], rtmp: ['rtsp', 'tcp', 'tls'],
  smtp: ['dns', 'imap', 'pop3'], pop3: ['smtp', 'imap', 'tls'],
  imap: ['smtp', 'pop3', 'tls'], ftp: ['tcp', 'ssh', 'smb'],
  smb: ['tcp', 'ethernet', 'ftp'], ssh: ['tcp', 'ftp', 'socks5'],
  'modbus-tcp': ['tcp', 'ethernet'], 'http-proxy': ['http', 'https', 'socks5'],
  socks5: ['http-proxy', 'ssh', 'udp'], 'reverse-proxy': ['https', 'tls', 'http-proxy'],
  wireguard: ['ip', 'udp', 'ipsec'], ipsec: ['ip', 'udp', 'wireguard'],
};

const aliases = new Map([
  ['Wi-Fi (WPA2)', 'wifi'], ['WPA3-Personal', 'wpa3'],
  ['DNS over HTTPS (DoH)', 'doh'], ['TLS/SSL', 'tls'],
]);

function tableRows(markdown) {
  return [...markdown.matchAll(/^\| \*\*(.+?)\*\* \| (.+) \|$/gm)]
    .map(([, heading, columns]) => [heading, ...columns.split(' | ').map(plain)]);
}

function makeTopic(name, purpose, detail) {
  const id = aliases.get(name) ?? name.toLowerCase().replaceAll(' ', '-');
  if (!related[id]) throw new Error(`У темы ${name} отсутствуют связи`);
  return { id, name, purpose, detail, related: related[id] };
}

function makeGroup([id, file]) {
  const markdown = read(`notes/${file}.md`);
  const title = markdown.match(/^# \d+\. (.+)$/m)[1];
  const paragraphs = markdown.split('\n\n');
  const intro = paragraphs[2].startsWith('#') || paragraphs[2].startsWith('|')
    ? ''
    : plain(paragraphs[2]);
  const conclusion = paragraphs.filter((paragraph) => paragraph.startsWith('**')).map(plain).join('\n\n');
  const sources = [...paragraphs.at(-1).matchAll(/\[([^\]]+)\]\((https?:[^)]+)\)/g)]
    .map(([, label, url]) => ({ label, url }));
  const topics = tableRows(markdown).map((cells) => makeTopic(...cells));
  if (id === 'services') {
    const dns = makeTopic('DNS', 'Находит записи, связанные с доменным именем.',
      plain(markdown.match(/## DNS\n\n([\s\S]+?)\n\n## /)[1]));
    const ntp = makeTopic('NTP', 'Синхронизирует часы устройств по сети.',
      plain(markdown.match(/## NTP\n\n(.+?)\n\n/)[1]));
    topics.unshift(dns);
    topics.push(ntp);
  }
  return { id, title, intro, conclusion, sources, topics };
}

const step = (title, from, to, wire, body) => ({ title, from, to, wire, body });
const scenarios = [
  {
    id: 'https',
    title: 'Открываем сайт',
    summary: 'Браузер впервые открывает www.example.com по HTTPS. Номера строк относятся к учебной трассе Protocol Explorer.',
    steps: [
      step('Узнаём IP-адрес', 'Браузер', 'DNS-резолвер', 'DNS · A · строки 1–2',
        'Клиент 192.168.1.10 обращается к резолверу 8.8.8.8. Тот возвращает запись A с IPv4-адресом 203.0.113.10.'),
      step('Открываем соединение', 'Браузер', 'Веб-сервер', 'TCP · 52411 ↔ 443 · строки 3–5',
        'Клиент отправляет SYN, сервер возвращает SYN/ACK, клиент подтверждает ответ сообщением ACK.'),
      step('Устанавливаем защищённый канал', 'Браузер', 'Веб-сервер', 'TLS 1.3 · ClientHello → Finished · строки 6–8',
        'Стороны согласуют параметры соединения. Браузер проверяет сертификат, участники получают ключи для защиты обмена.'),
      step('Запрашиваем страницу', 'Браузер', 'Веб-сервер', 'TLS Application Data · строка 9',
        'HTTP-запрос передаётся внутри TLS-записи. В симуляции его видно как данные приложения TLS.'),
      step('Получаем ответ', 'Веб-сервер', 'Браузер', 'TLS Application Data · строка 11',
        'Сервер отправляет ответ HTTP по тому же защищённому соединению. Для HTTP/3 используется QUIC поверх UDP.'),
    ],
  },
  {
    id: 'webrtc',
    title: 'Начинаем видеозвонок',
    summary: 'Два браузера согласуют параметры связи и выбирают путь для звука и видео.',
    steps: [
      step('Входим в звонок', 'Браузер', 'Сервер сигнализации', 'WebSocket поверх TLS · строки 1–2',
        'Браузер сообщает о входе и получает информацию о втором участнике.'),
      step('Выясняем внешний адрес', 'Браузер', 'STUN-сервер', 'STUN · Binding Request / Response',
        'Сервер сообщает адрес и порт, с которых запрос виден снаружи.'),
      step('Согласуем медиасеанс', 'Первый браузер', 'Второй браузер', 'SDP · ICE',
        'Браузеры обмениваются описаниями и проверяют возможные пути. При недоступности прямого пути можно использовать TURN.'),
      step('Передаём звук и видео', 'Первый браузер', 'Второй браузер', 'DTLS → SRTP поверх UDP',
        'После DTLS-рукопожатия по выбранному пути идут защищённые медиапакеты в обе стороны.'),
    ],
  },
  {
    id: 'mail',
    title: 'Доставляем письмо',
    summary: 'Письмо проходит через почтовые серверы и становится доступным в ящике получателя.',
    steps: [
      step('Отправляем письмо', 'Почтовое приложение', 'Исходящий сервер', 'SMTP · TCP 465 · TLS',
        'Клиент передаёт адреса отправителя и получателя, затем содержимое письма.'),
      step('Ищем сервер получателя', 'Исходящий сервер', 'DNS-резолвер', 'DNS · запись MX',
        'Запись MX указывает, какой почтовый сервер принимает сообщения для домена получателя.'),
      step('Доставляем в ящик', 'Исходящий сервер', 'Сервер получателя', 'SMTP · TCP 25 · STARTTLS в примере',
        'Один сервер пересылает сообщение другому. Сервер получателя помещает его в ящик.'),
      step('Открываем письмо', 'Приложение получателя', 'Сервер получателя', 'IMAP · TCP 993 · TLS',
        'Клиент открывает папку и получает письмо по IMAP. Для скачивания писем также можно использовать POP3.'),
    ],
  },
];

const groups = groupsByFile.map(makeGroup);
const glossary = tableRows(read('glossary.md')).map(([term, definition]) => ({ term, definition }));
const quiz = [...read('notes/08-scenarios.md').matchAll(/<summary>(.+?)<\/summary>\n\n(.+?)\n\n<\/details>/g)]
  .map(([, question, answer]) => ({ question, answer: plain(answer) }));
const topics = groups.flatMap((group) => group.topics);
const ids = new Set(topics.map((topic) => topic.id));
if (topics.length !== 39 || ids.size !== 39 || glossary.length !== 14 || quiz.length !== 3 ||
    topics.some((topic) => !topic.detail || topic.related.some((id) => !ids.has(id)))) {
  throw new Error('Проверьте количество тем и связи в каталоге');
}

const output = new URL('docs/', root);
mkdirSync(output, { recursive: true });
writeFileSync(new URL('data.js', output),
  '// Сгенерировано командой node scripts/build-data.mjs\n' +
  `window.protocolNotebook = ${JSON.stringify({ groups, scenarios, glossary, quiz }, null, 2)};\n`);
