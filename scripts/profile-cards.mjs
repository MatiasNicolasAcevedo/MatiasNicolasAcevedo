// Genera los trofeos y las tarjetas de assets/ sin servicios de terceros.
//   node scripts/profile-cards.mjs           usa los mínimos de profile-data.json
//   GITHUB_TOKEN=... node scripts/profile-cards.mjs --live   suma lo que GitHub informa hoy
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { CUP, LAUREL } from './trophy-art.mjs'

const LOGIN = 'MatiasNicolasAcevedo'
const FIRST_YEAR = 2022
const C = { bg: '#0c1f21', line: '#2c5552', text: '#eef6f4', muted: '#a9cfc7', mint: '#40d6be', gold: '#f2c14e', silver: '#c9d6df', laurel: '#4f9d7c' }
const FONT = 'font-family="Arial,Helvetica,sans-serif"'
const LANGUAGE_COLORS = { Java: '#f2994a', TypeScript: '#4a9eea', JavaScript: '#f2d14e', Otros: '#8aa6a1' }

// Umbrales de ryo-ma/github-profile-trophy.
const COMMIT_RANKS = [['SSS', 4000], ['SS', 2000], ['S', 1000], ['AAA', 500], ['AA', 200], ['A', 100]]
const PR_RANKS = [['SSS', 1000], ['SS', 500], ['S', 200], ['AAA', 100], ['AA', 50], ['A', 20]]
const rank = (ranks, score) => ranks.find(([, min]) => score >= min)?.[0] ?? 'B'

const plus = (n, step = 100) => `+${String(Math.floor(n / step) * step).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`

async function live() {
  const years = Array.from({ length: new Date().getUTCFullYear() - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i)
  const query = `query($login: String!, $prs: String!) {
    user(login: $login) {${years.map((y) => `
      y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { contributionCalendar { totalContributions } }`).join('')}
    }
    search(query: $prs, type: ISSUE) { issueCount }
  }`
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: LOGIN, prs: `author:${LOGIN} type:pr is:merged` } }),
  })
  const body = await response.json()
  if (!response.ok || body.errors || !body.data?.user) {
    throw new Error(`GitHub respondió ${response.status}: ${JSON.stringify(body.errors ?? body.message)}`)
  }
  return {
    contributions: years.reduce((sum, y) => sum + body.data.user[`y${y}`].contributionCalendar.totalContributions, 0),
    mergedPrs: body.data.search.issueCount,
  }
}

const svg = (width, height, label, content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}">
<rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="6" fill="${C.bg}" stroke="${C.line}"/>
${content}
</svg>
`

function trophy({ title, badge, top, bottom, color = C.gold }) {
  const side = (x) => `<svg x="${x}" y="35" width="65" height="65" viewBox="0 0 30 30" fill="${color}" opacity=".75">${CUP}</svg>`
  const extra = { SS: side(68), SSS: side(7) + side(68) }[badge] ?? ''
  const letter = /^[SAB]+$/.test(badge) ? badge[0] : badge
  const line = (y, size, fill, value) => `<text x="55" y="${y}" text-anchor="middle" ${FONT} font-weight="bold" font-size="${size}" fill="${fill}">${value}</text>`
  return svg(110, 110, `${title}: ${top}, ${bottom}`, `<svg width="90pt" height="90pt" viewBox="0 0 100 100"><g transform="translate(20 60) scale(.004 -.004)" fill="${C.laurel}">${LAUREL.map((d) => `<path d="${d}"/>`).join('')}</g></svg>
${extra}<svg x="28" y="20" width="100" height="100" viewBox="0 0 30 30" fill="${color}">${CUP}<circle cx="8" cy="6" r="4" fill="#fff"/><text x="8" y="8.1" text-anchor="middle" ${FONT} font-weight="bold" font-size="${letter.length > 2 ? 4 : letter.length > 1 ? 5 : 6}" fill="${C.bg}">${letter}</text></svg>
${line(17, 12.5, C.mint, title)}
${line(88, 10.5, C.text, top)}
${line(101, 10, C.muted, bottom)}`)
}

function statsCard(d) {
  const rows = [
    ['Contribuciones', plus(d.contributions)],
    ['Commits', plus(d.commits)],
    ['Pull requests mergeados', plus(d.mergedPrs)],
    ['Repositorios', plus(d.repositories, 10)],
  ]
  return svg(400, 200, `Actividad en GitHub: ${rows.map((r) => r.join(' ')).join(', ')}`, `<text x="24" y="36" ${FONT} font-weight="bold" font-size="18" fill="${C.mint}">Actividad en GitHub</text>
${rows.map(([label, value], i) => `<circle cx="29" cy="${64 + i * 30}" r="4" fill="${C.gold}"/><text x="44" y="${69 + i * 30}" ${FONT} font-size="15" fill="${C.text}">${label}</text><text x="376" y="${70 + i * 30}" text-anchor="end" ${FONT} font-weight="bold" font-size="18" fill="${C.text}">${value}</text>`).join('\n')}
<text x="24" y="186" ${FONT} font-size="12" fill="${C.muted}">Incluye repositorios privados</text>`)
}

function languagesCard(languages) {
  const entries = Object.entries(languages)
  const total = entries.reduce((sum, [, n]) => sum + n, 0)
  let x = 24
  const bar = entries.map(([name, n]) => {
    const width = (n / total) * 352
    const part = `<rect x="${x.toFixed(1)}" y="56" width="${width.toFixed(1)}" height="12" fill="${LANGUAGE_COLORS[name]}"/>`
    x += width
    return part
  }).join('')
  // Reparte el redondeo para que los porcentajes sumen 100.
  const exact = entries.map(([name, n]) => ({ name, value: Math.floor((n / total) * 100), rest: ((n / total) * 100) % 1 }))
  const missing = 100 - exact.reduce((sum, e) => sum + e.value, 0)
  ;[...exact].sort((a, b) => b.rest - a.rest).slice(0, missing).forEach((e) => { e.value += 1 })
  const percent = (name) => `${exact.find((e) => e.name === name).value} %`
  const legend = entries.map(([name], i) => {
    const [left, top] = [24 + (i % 2) * 184, 98 + Math.floor(i / 2) * 28]
    return `<circle cx="${left + 5}" cy="${top - 5}" r="5" fill="${LANGUAGE_COLORS[name]}"/><text x="${left + 18}" y="${top}" ${FONT} font-size="15" fill="${C.text}">${name} <tspan fill="${C.muted}">${percent(name)}</tspan></text>`
  }).join('\n')
  return svg(400, 200, `Lenguaje principal por repositorio: ${entries.map(([name]) => `${name} ${percent(name)}`).join(', ')}`, `<text x="24" y="36" ${FONT} font-weight="bold" font-size="18" fill="${C.mint}">Lenguajes por repositorio</text>
<clipPath id="r"><rect x="24" y="56" width="352" height="12" rx="6"/></clipPath><g clip-path="url(#r)">${bar}</g>
${legend}
<text x="24" y="186" ${FONT} font-size="12" fill="${C.muted}">Según el lenguaje principal de cada repo</text>`)
}

const data = JSON.parse(await readFile(new URL('./profile-data.json', import.meta.url), 'utf8'))
if (process.argv.includes('--live')) {
  const now = await live()
  console.log('GitHub hoy:', now)
  for (const key of Object.keys(now)) data[key] = Math.max(data[key], now[key])
}

const files = {
  'trophies/hackathon-justina': trophy({ title: 'Hackathon', badge: '1º', top: 'Primer puesto', bottom: 'Justina Lo Cane' }),
  'trophies/pull-requests': trophy({ title: 'Pull Requests', badge: rank(PR_RANKS, data.mergedPrs), top: `${plus(data.mergedPrs)}`, bottom: 'mergeados' }),
  'trophies/commits': trophy({ title: 'Commits', badge: rank(COMMIT_RANKS, data.commits), top: `${plus(data.commits)}`, bottom: 'en GitHub' }),
  'trophies/hackathon-openlab': trophy({ title: 'Hackathon', badge: '2º', top: 'Segundo puesto', bottom: 'Openlab', color: C.silver }),
  'trophies/mvps': trophy({ title: 'MVPs', badge: '7', top: '7 en equipo', bottom: 'No Country' }),
  'trophies/certificados': trophy({ title: 'Formación', badge: '50+', top: '+50 certificados', bottom: 'IT' }),
  stats: statsCard(data),
  languages: languagesCard(data.languagesByRepository),
}
await mkdir('assets/trophies', { recursive: true })
await Promise.all(Object.entries(files).map(([name, content]) => writeFile(`assets/${name}.svg`, content)))
