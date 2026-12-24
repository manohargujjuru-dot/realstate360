const sharp = require("sharp");
["bd46", "e7fa", "4b7c"].forEach((id, i) => {
  let dir =
    "C:/Users/my pc/.codex/generated_images/01a2978e-1741-7753-8982-8092291f8755/";
  let f =
    dir +
    require("fs")
      .readdirSync(dir)
      .find((s) => s.startsWith("exec-" + id));
  sharp(f)
    .webp({ quality: 91 })
    .toFile("public/" + ["room", "garden", "sky"][i] + ".webp");
});
