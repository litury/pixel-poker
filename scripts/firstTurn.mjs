export async function firstTurn(page, navigate) {
  function dealFirst() {
    window.originalRandom = Math.random;
    Math.random = () => 0.51;
  }
  if (navigate) {
    await page.evaluate(dealFirst);
    await navigate();
  } else {
    await page.addInitScript(dealFirst);
    await page.goto(new URL("/solo", page.url()).href);
  }
  await page.locator(".actions.choosing .red:enabled").waitFor();
  await page.evaluate(() => { Math.random = window.originalRandom; });
}
