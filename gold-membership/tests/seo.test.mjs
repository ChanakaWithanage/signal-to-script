import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../public/", import.meta.url);
const html = (page) => readFileSync(new URL(page, root), "utf8");
test("Gold public pages have canonical, social previews and crawlable sitemap", () => {
  for (const [file, canonical] of [["index.html", "https://gold.signaltoscript.com/"], ["pricing.html", "https://gold.signaltoscript.com/pricing"]]) {
    const content = html(file);
    assert.ok(content.includes('<link rel="canonical" href="' + canonical + '">'), file);
    assert.ok(content.includes('<meta property="og:url" content="' + canonical + '">'), file);
    for (const property of ["og:title", "og:description", "og:image"]) {
      assert.ok(content.includes('property="' + property + '"'), file + " missing " + property);
    }
  }
  assert.ok(html("robots.txt").includes("https://gold.signaltoscript.com/sitemap.xml"));
  const sitemap = html("sitemap.xml");
  assert.ok(sitemap.includes("<loc>https://gold.signaltoscript.com/</loc>"));
  assert.ok(sitemap.includes("<loc>https://gold.signaltoscript.com/pricing</loc>"));
  assert.ok(!sitemap.includes("admin.html"));
});
