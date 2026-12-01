import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import tailwind from "@tailwindcss/postcss";
import postcss from "postcss";
import { renderToStaticMarkup } from "react-dom/server";
import { LandingPage } from "../src/components/landing-page";
import { localeOptions } from "../src/i18n/locale-options";

async function buildLandingPages() {
  const output = resolve("public/landing-assets");
  const stylesheet = resolve("src/app/globals.css");
  const [styles, languageScript] = await Promise.all([
    readFile(stylesheet, "utf8"),
    readFile("scripts/landing-language.js", "utf8"),
  ]);
  const css = await postcss([tailwind({ optimize: true })]).process(styles, { from: stylesheet });
  await mkdir(output, { recursive: true });
  await writeFile(resolve(output, "landing.css"), css.css);

  for (const { code } of localeOptions) {
    const { landing } = JSON.parse(await readFile(`src/messages/${code}.json`, "utf8"));
    const html = renderToStaticMarkup(
      <html lang={code}>
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="description" content="Veterinary management application" />
          <title>VetApp</title>
          <link rel="icon" href="/images/vetapp-logo.png" />
          <link rel="stylesheet" href="/landing-assets/landing.css" />
        </head>
        <body>
          <LandingPage locale={code} messages={landing} />
          <script dangerouslySetInnerHTML={{ __html: languageScript }} />
        </body>
      </html>,
    );
    await writeFile(resolve(output, `${code}.html`), `<!doctype html>${html}`);
  }
}

buildLandingPages().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
