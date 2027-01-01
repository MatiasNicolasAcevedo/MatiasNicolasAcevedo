// Genera assets/activity-light.svg y assets/activity-dark.svg con la actividad pública de GitHub.
// Uso: GITHUB_TOKEN=... node scripts/activity-card.mjs [usuario]
//      node scripts/activity-card.mjs --data datos.json   (sin red, para probar el diseño)
// datos.json: { "total": 0, "mergedPrs": 0, "days": [{ "date": "AAAA-MM-DD", "count": 0 }] }
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const WEEKS = 26
const ACTIVE_WINDOW = 90
const THEMES = {
  light: { bg: '#ffffff', border: '#d1d9e0', text: '#1f2328', muted: '#59636e', bar: '#1a7f64', empty: '#d1d9e0' },
  dark: { bg: '#0d1117', border: '#3d444d', text: '#f0f6fc', muted: '#9198a1', bar: '#3fb68f', empty: '#3d444d' },
}
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const number = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

async function fetchData(login) {
  const query = `query($login: String!, $prs: String!) {
    user(login: $login) { contributionsCollection { contributionCalendar {
      totalContributions weeks { contributionDays { date contributionCount } } } } }
    search(query: $prs, type: ISSUE) { issueCount }
  }`
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { login, prs: `author:${login} type:pr is:merged is:public` } }),
  })
  const body = await response.json()
  if (!response.ok || body.errors || !body.data?.user) {
    throw new Error(`GitHub respondió ${response.status}: ${JSON.stringify(body.errors ?? body.message)}`)
  }
  const calendar = body.data.user.contributionsCollection.contributionCalendar
  return {
    total: calendar.totalContributions,
    mergedPrs: body.data.search.issueCount,
    days: calendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount }))),
  }
}

function render({ total, mergedPrs, days }, c) {
  const weeks = []
  for (let end = days.length; end > 0 && weeks.length < WEEKS; end -= 7) {
    const slice = days.slice(Math.max(0, end - 7), end)
    weeks.unshift({ date: slice[0].date, count: slice.reduce((sum, d) => sum + d.count, 0) })
  }
  const active = days.slice(-ACTIVE_WINDOW).filter((d) => d.count > 0).length
  const tiles = [
    [number(total), 'contribuciones en 12 meses'],
    [number(mergedPrs), 'PRs mergeados en repos públicos'],
    [`${active} de ${ACTIVE_WINDOW}`, 'días activos, últimos tres meses'],
  ]
  const max = Math.max(1, ...weeks.map((w) => w.count))
  const [left, base, height, step] = [28, 218, 72, 784 / WEEKS]
  let lastMonth = ''
  const bars = weeks.map((w, i) => {
    const x = (left + i * step).toFixed(1)
    const h = w.count ? Math.max(3, (w.count / max) * height) : 2
    const month = MONTHS[Number(w.date.slice(5, 7)) - 1]
    const label = month !== lastMonth && i < WEEKS - 1 && (i > 0 || Number(w.date.slice(8)) <= 14)
      ? `<text x="${x}" y="238" class="m">${month}</text>` : ''
    lastMonth = month
    return `<rect x="${x}" y="${(base - h).toFixed(1)}" width="${(step - 6).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${w.count ? c.bar : c.empty}"/>${label}`
  })
  const summary = tiles.map(([value, label]) => `${value} ${label}`).join(', ')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="256" viewBox="0 0 840 256" role="img" aria-label="Actividad en GitHub: ${summary}">
<style>text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}.v{font-size:32px;font-weight:600;fill:${c.text}}.l{font-size:15px;fill:${c.muted}}.m{font-size:14px;fill:${c.muted}}</style>
<rect x=".5" y=".5" width="839" height="255" rx="8" fill="${c.bg}" stroke="${c.border}"/>
${tiles.map(([value, label], i) => `<text x="${left + i * 268}" y="54" class="v">${value}</text><text x="${left + i * 268}" y="78" class="l">${label}</text>`).join('\n')}
<text x="${left}" y="124" class="m">Contribuciones por semana, últimos seis meses</text>
${bars.join('\n')}
</svg>
`
}

const [flag, file] = process.argv.slice(2)
const data = flag === '--data'
  ? JSON.parse(await readFile(file, 'utf8'))
  : await fetchData(flag ?? 'MatiasNicolasAcevedo')
await mkdir('assets', { recursive: true })
for (const [name, colors] of Object.entries(THEMES)) {
  await writeFile(`assets/activity-${name}.svg`, render(data, colors))
}
