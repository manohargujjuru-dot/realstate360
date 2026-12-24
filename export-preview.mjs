import { build } from "vite";
import fs from "node:fs";
const assets = Object.fromEntries(
  fs
    .readdirSync("public")
    .filter((n) => n.endsWith(".webp"))
    .map((n) => [
      n,
      "data:image/webp;base64," +
        fs.readFileSync("public/" + n).toString("base64"),
    ]),
);
const preview = {
  name: "offline-preview",
  enforce: "pre",
  transform(code, id) {
    if (!id.endsWith(".tsx") || id.includes("node_modules")) return;
    return code
      .replace(/srcSet=\{[^}]*\}/g, "")
      .replace(/srcSet="[^"]*"/g, "")
      .replaceAll('"./" + key + ".webp"', 'window.pics[key+".webp"]')
      .replaceAll('"./" + id + ".webp"', 'window.pics[id+".webp"]')
      .replaceAll(
        '"./study-" + phase + ".webp"',
        'window.pics["study-"+phase+".webp"]',
      )
      .replaceAll(
        '"./" + frames[i][0] + ".webp"',
        'window.pics[frames[i][0]+".webp"]',
      )
      .replace(/src="\.\/([^"]+\.webp)"/g, 'src={window.pics["$1"]}');
  },
};
const result = await build({
  plugins: [preview],
  base: "./",
  build: {
    write: false,
    assetsInlineLimit: 3000000,
    cssCodeSplit: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const output = result.output;
console.log(output.map((o) => o.fileName));
const js = output.find((c) => c.type === "chunk").code;
const css = output.find((c) => c.fileName.endsWith(".css")).source;
fs.writeFileSync(
  "AvaraStackGallery.html",
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Avara Builders</title><style>' +
    css +
    '</style><body><div id="root"></div><script>if(!location.hash)location.hash="/gallery";window.pics=' +
    JSON.stringify(assets) +
    '</script><script type="module">' +
    js.replaceAll("</script", "<\\/script") +
    "</script></body></html>",
);
