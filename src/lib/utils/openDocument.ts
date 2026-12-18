import { apiRequest } from "@/lib/api/request";

// Reserve the tab during the user's click, before requesting a short-lived URL.
export async function openDocument(path: string, blocked: string) {
  const tab = window.open("about:blank", "_blank");
  if (!tab) throw new Error(blocked);
  tab.opener = null;
  try {
    const { url } = await apiRequest<{ url: string }>("GET", path);
    const target = new URL(url, window.location.origin);
    if (!url || (target.protocol !== "https:" && target.origin !== window.location.origin)) {
      throw new Error(blocked);
    }
    if (!tab.closed) tab.location.replace(target.href);
  } catch (error) {
    tab.close();
    throw error;
  }
}
