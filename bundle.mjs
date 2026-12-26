import { readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync("dist/" + file, "utf8");
const data = (file, mime) =>
  "data:" + mime + ";base64," + readFileSync("dist/" + file).toString("base64");
let html = read("index.html");
const script = html.match(/<script[^>]+src="\/(.*?)"[^>]*><\/script>/);
const styles = html.match(/<link rel="stylesheet"[^>]+href="\/(.*?)"[^>]*>/);
let js = read(script[1]),
  css = read(styles[1]);
for (const name of ["amb", "gun", "boom"])
  js = js.replaceAll("./" + name + ".mp3", data(name + ".mp3", "audio/mpeg"));
js = js.replace(/\.\/((?:steel|paint|rock)(?:-normal|-orm)?\.png)/g, (_, file) =>
  data(file, "image/png"),
);
css = css.replace(
  /url\(\/?([^)]+)\)/g,
  (_, path) =>
    "url(" +
    data(
      path,
      path.endsWith(".png") ? "image/png" : "font/" + path.split(".").pop(),
    ) +
    ")",
);
html = html
  .replace(styles[0], () => "<style>" + css + "</style>")
  .replace(
    script[0],
    () =>
      '<script type="module">' +
      js.replaceAll("</script", "<\\/script") +
      "</script>",
  );
writeFileSync("Descent 5.html", html);
