// Renders a 32x32 status favicon on a canvas and returns a data URL.
// Shared between content.js and preview.html — no extension APIs here.

const PRTS_STYLES = {
  ci_passing:        { bg: "#1a7f37", glyph: "check" },       // green check
  approved:          { bg: "#1a7f37", glyph: "doublecheck" }, // green double check
  ci_failing:        { bg: "#cf222e", glyph: "cross" },       // red X
  changes_requested: { bg: "#bc4c00", glyph: "diff" },        // orange +/-
  ci_pending:        { bg: "#bf8700", glyph: "dot" },         // yellow dot
  conflict:          { bg: "#82071e", glyph: "bang" },        // dark red !
  merged:            { bg: "#8250df", glyph: "merge" },       // purple merge arrow
  open:              { bg: "#0969da", glyph: "dot" },         // blue dot: open, no signal yet
  closed:            { bg: "#59636e", glyph: "cross" },       // gray X
  draft:             { bg: "#59636e", glyph: "dot" },         // gray dot
  error:             { bg: "#59636e", glyph: "question" },    // gray ?
};

function prtsDrawFavicon(badge, doc) {
  const style = PRTS_STYLES[badge];
  if (!style) return null;

  const d = doc || document;
  const canvas = d.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");

  // Filled circle
  ctx.beginPath();
  ctx.arc(16, 16, 15, 0, Math.PI * 2);
  ctx.fillStyle = style.bg;
  ctx.fill();

  ctx.strokeStyle = "#ffffff";
  ctx.fillStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  switch (style.glyph) {
    case "check":
      prtsCheck(ctx, 0);
      break;
    case "doublecheck":
      ctx.lineWidth = 3.4;
      prtsCheck(ctx, -3.6);
      prtsCheck(ctx, 3.6);
      break;
    case "cross":
      ctx.beginPath();
      ctx.moveTo(10.5, 10.5); ctx.lineTo(21.5, 21.5);
      ctx.moveTo(21.5, 10.5); ctx.lineTo(10.5, 21.5);
      ctx.stroke();
      break;
    case "diff": // plus over minus: "changes requested"
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(10, 11.5); ctx.lineTo(22, 11.5);   // plus horizontal
      ctx.moveTo(16, 5.5);  ctx.lineTo(16, 17.5);   // plus vertical
      ctx.moveTo(10, 24);   ctx.lineTo(22, 24);     // minus
      ctx.stroke();
      break;
    case "dot":
      ctx.beginPath();
      ctx.arc(16, 16, 5.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "merge": // simplified git-merge glyph
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(11, 7); ctx.lineTo(11, 25);        // trunk
      ctx.moveTo(11, 12);
      ctx.quadraticCurveTo(12, 18, 20, 18);         // branch into node
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(22, 18, 3.2, 0, Math.PI * 2);         // merge node
      ctx.fill();
      break;
    case "bang":
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(16, 8); ctx.lineTo(16, 18);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(16, 24.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "question":
      ctx.font = "bold 20px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("?", 16, 17);
      break;
  }
  return canvas.toDataURL("image/png");
}

function prtsCheck(ctx, dx) {
  ctx.beginPath();
  ctx.moveTo(9 + dx, 16.5);
  ctx.lineTo(14 + dx, 21.5);
  ctx.lineTo(23 + dx, 10.5);
  ctx.stroke();
}
