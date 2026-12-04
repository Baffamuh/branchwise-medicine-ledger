import { COMPANY_NAME } from "./format";

/** Standard head tags for a page of the management software. */
export function pageHead(title: string, description: string) {
  const full = `${title} · ${COMPANY_NAME}`;
  return {
    meta: [
      { title: full },
      { name: "description", content: description },
      { property: "og:title", content: full },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  };
}
