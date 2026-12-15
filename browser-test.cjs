// With Playwright and Chrome installed, run against pnpm dev or pass a deployed URL.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')

async function exercise(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const panel = page.locator('.tablet')
  const minutes = page.locator('.sheet-b [contenteditable=plaintext-only]')
  const confirm = () => panel.getByRole('button', { name: /^Confirm \d/ }).click()
  const totals = async (budget, launch) => {
    await page.waitForFunction(([cost, date]) => {
      const text = document.querySelector('.tablet-totals')?.innerText
      return text?.includes(cost) && text.includes(date)
    }, [budget, launch])
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }

  try {
    await page.goto(process.argv[2] || 'http://localhost:5183/')
    await totals('$118,000', 'May 17')
    assert.equal(await panel.evaluate(el => getComputedStyle(el).opacity), '1')
    await totals('$131,500', 'May 31')
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
    const review = panel.getByRole('button', { name: /Confirm 4 proposals/ })
    assert.ok(await review.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight))
    await page.getByRole('radio', { name: 'Preview minutes' }).click()
    await totals('$131,500', 'May 31')
    await page.getByRole('radio', { name: 'Preview SOW' }).click()
    await totals('$118,000', 'May 17')
    await page.getByRole('radio', { name: 'Preview minutes' }).click()
    await confirm()
    assert.match(await panel.innerText(), /4 confirmed/)
    const original = await minutes.textContent()
    await minutes.fill(original.replace('$109,500', '$120,000'))
    assert.match(await panel.innerText(), /Confirm 1 proposal/)
    await confirm()
    await totals('$142,000', 'May 31')

    // Removing the precise amount invalidates its approval even if the other three still stand.
    await minutes.fill(original.replace('$109,500', 'about $109,500'))
    const remaining = await panel.innerText()
    assert.match(remaining, /Needs review/)
    assert.match(await panel.locator('.tablet-totals').innerText(), /Withheld/)
    assert.doesNotMatch(await panel.locator('.tablet-totals').innerText(), /22,000/)
    assert.match(remaining, /3 confirmed/)
    assert.doesNotMatch(remaining, /All confirmed/)
    await panel.getByRole('button', { name: 'Undo all' }).click()
    assert.match(await panel.innerText(), /Confirm 3 proposals/)
    assert.deepEqual(errors, [])
    console.log(width, 'passed')
  } finally {
    await page.close()
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    for (const width of [390, 1440]) await exercise(browser, width)
  } finally {
    await browser.close()
  }
}
main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
