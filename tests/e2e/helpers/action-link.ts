import { expect, type APIRequestContext } from "@playwright/test";

/**
 * Brevo's click tracking replaces the Keycloak links of a mail with https://<id>.sendibt<n>.com/tr/cl/..., which answers
 * with a 302 to the real link. That host is the only redirector this helper looks through.
 */
const TRACKER_HOST = /(^|\.)sendibt\d*\.com$/i;
/** Only click-tracking links redirect to the real link; /tr/op/ is the open-tracking pixel link, which may hang. */
const CLICK_PATH = /^\/tr\/cl\//;
const MAX_HOPS = 3;
const HOP_TIMEOUT_MS = 10_000;

function env(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing test configuration: ${name}`);
  return value;
}

/**
 * Waits for the Keycloak action-token link (verify email / set password) of the newest mail sent to `email` in the
 * TempMail.Plus inbox, skipping the mail `previousId`. Returns the mail id and the link.
 */
export async function actionLink(request: APIRequestContext, email: string, realm: string, previousId = "") {
  const inbox = new URL("/api/mails", env("E2E_TEMPMAIL_URL"));
  const idp = new URL(env("E2E_KEYCLOAK_URL"));
  const isActionLink = (link: URL) => link.origin === idp.origin
    && link.pathname.endsWith("/realms/" + realm + "/login-actions/action-token");

  /**
   * The action link itself, or the one a tracking link leads to. The redirect is read, never followed
   * (maxRedirects: 0): following it would open the single-use action token before the test does.
   */
  async function resolve(link: URL): Promise<URL | null> {
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      if (isActionLink(link)) return link;
      if (!TRACKER_HOST.test(link.hostname) || !CLICK_PATH.test(link.pathname)) return null;
      // A tracker that does not answer is just not the link we want: try the next one instead of failing the poll.
      const response = await request.get(link.href, { maxRedirects: 0, failOnStatusCode: false, timeout: HOP_TIMEOUT_MS }).catch(() => null);
      const location = response?.headers()["location"];
      if (!response || response.status() < 300 || response.status() >= 400 || !location) return null;
      link = new URL(location, link);
    }
    return null;
  }

  let result = { id: "", url: "" };
  await expect.poll(async () => {
    const search = await request.get(inbox.href, { params: { email } });
    expect(search.status()).toBe(200);
    const list = await search.json();
    expect(list.result, "TempMail.Plus inbox read").toBe(true);
    for (const message of list.mail_list) {
      const id = String(message.mail_id);
      if (id === previousId) continue;
      const detail = await request.get(inbox.href + "/" + encodeURIComponent(id), { params: { email } });
      expect(detail.status()).toBe(200);
      const body = await detail.json();
      for (const raw of (String(body.html || "") + "\n" + String(body.text || "")).match(/https?:\/\/[^\s<>"']+/g) || []) {
        const link = await resolve(new URL(raw.replace(/&amp;/g, "&")));
        if (link) {
          result = { id, url: link.href };
          return true;
        }
      }
    }
    return false;
  }, { timeout: 90_000, intervals: [2000, 5000] }).toBe(true);
  return result;
}
