// Hält Status-Labels und die Status-Spalte des Projekt-Boards im Takt.
// Läuft in GitHub Actions (siehe .github/workflows/issue-status.yml), ohne Abhängigkeiten.
//
//   Issue-Ereignis:     geschlossen → Done, status: in review → In Review,
//                       status: in progress → In Progress, sonst → Todo
//   Pull Request:       liest „Closes/Fixes/Resolves #n“ im PR-Text
//                       offen, kein Entwurf → status: in review
//                       Entwurf oder ohne Merge geschlossen → status: in progress
//   workflow_dispatch:  bringt alle Issues auf Stand und aufs Board

import { readFileSync } from 'node:fs';

const API = process.env.GITHUB_API_URL || 'https://api.github.com';
const REPO = process.env.GITHUB_REPOSITORY;
const TOKEN = process.env.GITHUB_TOKEN;
const PROJECT_TOKEN = process.env.PROJECT_TOKEN;
const PROJECT_URL = process.env.PROJECT_URL;
const EVENT = process.env.GITHUB_EVENT_NAME;
const payload = process.env.GITHUB_EVENT_PATH
  ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
  : {};

const OPEN = 'status: open';
const PROGRESS = 'status: in progress';
const REVIEW = 'status: in review';
const STATUS_LABELS = [OPEN, PROGRESS, REVIEW];

const warn = (msg) => console.log(`::warning::${msg}`);

async function rest(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${TOKEN}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 404 && method === 'DELETE') return null;
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

async function restAll(path) {
  const all = [];
  for (let page = 1; ; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const batch = await rest('GET', `${path}${sep}per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

const labelsOf = (issue) => issue.labels.map((l) => (typeof l === 'string' ? l : l.name));

// Setzt genau ein Status-Label und gibt das aktualisierte Issue zurück.
async function setStatus(issue, label) {
  const labels = labelsOf(issue);
  for (const other of STATUS_LABELS) {
    if (other !== label && labels.includes(other)) {
      await rest('DELETE', `/repos/${REPO}/issues/${issue.number}/labels/${encodeURIComponent(other)}`);
    }
  }
  if (!labels.includes(label)) {
    await rest('POST', `/repos/${REPO}/issues/${issue.number}/labels`, { labels: [label] });
  }
  console.log(`#${issue.number}: ${label}`);
  return rest('GET', `/repos/${REPO}/issues/${issue.number}`);
}

function column(issue) {
  if (issue.state === 'closed') return 'Done';
  const labels = labelsOf(issue);
  if (labels.includes(REVIEW)) return 'In Review';
  if (labels.includes(PROGRESS)) return 'In Progress';
  return 'Todo';
}

// Issue-Nummern, die ein PR-Text mit Closes/Fixes/Resolves nennt.
function closingRefs(text) {
  const re = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)\b/gi;
  return [...new Set([...(text || '').matchAll(re)].map((m) => Number(m[1])))];
}

// Holt Issues zu den Nummern; PRs und fremde Nummern fallen heraus.
async function issuesFor(numbers) {
  const issues = [];
  for (const n of numbers) {
    try {
      const issue = await rest('GET', `/repos/${REPO}/issues/${n}`);
      if (!issue.pull_request) issues.push(issue);
    } catch (e) {
      warn(`#${n} nicht gefunden: ${e.message}`);
    }
  }
  return issues;
}

// ---- Board (GitHub Projects v2, nur per GraphQL) ----

let board; // { projectId, fieldId, options: Map(name → id) } oder null

async function gql(query, variables) {
  const res = await fetch(`${API}/graphql`, {
    method: 'POST',
    headers: { authorization: `Bearer ${PROJECT_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const data = await res.json();
  if (!res.ok || data.errors) throw new Error(JSON.stringify(data.errors || data));
  return data.data;
}

async function loadBoard() {
  if (board !== undefined) return board;
  board = null;
  if (!PROJECT_TOKEN || !PROJECT_URL) {
    const missing = [!PROJECT_TOKEN && 'Secret PROJECT_TOKEN', !PROJECT_URL && 'Variable PROJECT_URL'].filter(Boolean);
    warn(
      `Board wird nicht abgeglichen: ${missing.join(' und ')} ${missing.length > 1 ? 'fehlen' : 'fehlt'}. ` +
        'Die Labels werden trotzdem gepflegt.',
    );
    return board;
  }
  const m = PROJECT_URL.match(/github\.com\/(users|orgs)\/([^/]+)\/projects\/(\d+)/);
  if (!m) {
    warn(`PROJECT_URL „${PROJECT_URL}“ ist keine Board-Adresse wie https://github.com/users/<owner>/projects/<n>.`);
    return board;
  }
  const [, kind, login, number] = m;
  const owner = kind === 'users' ? 'user' : 'organization';
  const data = await gql(
    `query($login: String!, $number: Int!) {
      ${owner}(login: $login) {
        projectV2(number: $number) {
          id
          field(name: "Status") {
            ... on ProjectV2SingleSelectField { id options { id name } }
          }
        }
      }
    }`,
    { login, number: Number(number) },
  );
  const project = data[owner]?.projectV2;
  if (!project?.field) {
    warn('Board oder sein Feld „Status“ nicht gefunden.');
    return board;
  }
  const options = new Map(project.field.options.map((o) => [o.name.toLowerCase(), o.id]));
  for (const name of ['Todo', 'In Progress', 'In Review', 'Done']) {
    if (!options.has(name.toLowerCase())) warn(`Im Status-Feld des Boards fehlt die Option „${name}“.`);
  }
  board = { projectId: project.id, fieldId: project.field.id, options };
  return board;
}

async function syncBoard(issue) {
  const b = await loadBoard();
  if (!b) return;
  const name = column(issue);
  const optionId = b.options.get(name.toLowerCase());
  if (!optionId) return;
  const { addProjectV2ItemById } = await gql(
    `mutation($project: ID!, $content: ID!) {
      addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } }
    }`,
    { project: b.projectId, content: issue.node_id },
  );
  await gql(
    `mutation($project: ID!, $item: ID!, $field: ID!, $option: String!) {
      updateProjectV2ItemFieldValue(input: {
        projectId: $project, itemId: $item, fieldId: $field,
        value: { singleSelectOptionId: $option }
      }) { projectV2Item { id } }
    }`,
    { project: b.projectId, item: addProjectV2ItemById.item.id, field: b.fieldId, option: optionId },
  );
  console.log(`#${issue.number}: Board → ${name}`);
}

// ---- Ereignisse ----

async function onIssue() {
  if (payload.issue.pull_request) return;
  await syncBoard(payload.issue);
}

async function onPullRequest() {
  const pr = payload.pull_request;
  if (pr.head.repo?.full_name !== REPO) {
    console.log('PR aus einem Fork: Issues bleiben unangetastet, Labels bitte von Hand setzen.');
    return;
  }
  const action = payload.action;
  if (action === 'closed' && pr.merged) return; // GitHub schließt das Issue, das Issue-Ereignis setzt Done.
  const label = action === 'closed' || pr.draft ? PROGRESS : REVIEW;
  for (const issue of await issuesFor(closingRefs(pr.body))) {
    if (issue.state !== 'open') continue;
    // Labels, die mit GITHUB_TOKEN gesetzt werden, lösen keinen neuen Lauf aus,
    // deshalb gleich hier das Board nachziehen.
    await syncBoard(await setStatus(issue, label));
  }
}

async function onDispatch() {
  const prs = await restAll(`/repos/${REPO}/pulls?state=open`);
  const inReview = new Set(
    prs.filter((pr) => !pr.draft && pr.head.repo?.full_name === REPO).flatMap((pr) => closingRefs(pr.body)),
  );
  const issues = (await restAll(`/repos/${REPO}/issues?state=all`)).filter((i) => !i.pull_request);
  for (let issue of issues) {
    if (issue.state === 'open') {
      const labels = labelsOf(issue);
      if (inReview.has(issue.number) && !labels.includes(REVIEW)) issue = await setStatus(issue, REVIEW);
      else if (!STATUS_LABELS.some((l) => labels.includes(l))) issue = await setStatus(issue, OPEN);
    }
    await syncBoard(issue);
  }
}

const handlers = { issues: onIssue, pull_request: onPullRequest, workflow_dispatch: onDispatch };
if (!handlers[EVENT]) {
  console.log(`Ereignis ${EVENT} wird nicht behandelt.`);
} else {
  await handlers[EVENT]();
}
