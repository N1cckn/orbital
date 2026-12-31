// Small helpers for talking to SEC EDGAR politely.
//
// The SEC's fair-access rules ask every automated client to identify itself with a
// User-Agent that includes a contact address, and to stay under 10 requests a second.
// This script sends well under one request a second.

export const SEC_USER_AGENT = process.env.SEC_USER_AGENT || 'ORBITAL student research site nnels036@fiu.edu';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let last = 0;
async function politeFetch(url) {
  const wait = last + 250 - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': SEC_USER_AGENT, 'Accept-Encoding': 'gzip, deflate' } });
    if (res.ok) return res;
    if (attempt >= 3 || (res.status !== 429 && res.status < 500)) {
      throw new Error(`SEC request failed (${res.status}) for ${url}`);
    }
    await sleep(2000 * attempt);
  }
}

export const secGetJson = async (url) => (await politeFetch(url)).json();
export const secGetText = async (url) => (await politeFetch(url)).text();

/** Link to a filing's main document, or to its index page when the document name is unknown. */
export function filingUrl(cik, accn, primaryDocument) {
  const base = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accn.replace(/-/g, '')}`;
  return primaryDocument ? `${base}/${primaryDocument}` : `${base}/${accn}-index.htm`;
}
