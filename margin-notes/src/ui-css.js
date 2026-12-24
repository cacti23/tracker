// Styles for the toolbar, popover and markers (they live in a shadow root).
Margin.UI_CSS = `
:host { all: initial; }
* { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
[hidden] { display: none !important; }
.bar, .pop, .toast {
  position: fixed; display: flex; align-items: center; gap: 6px;
  background: #1f2937; color: #f9fafb; border-radius: 10px; padding: 6px 8px;
  box-shadow: 0 6px 24px rgba(0,0,0,.25); font-size: 13px; line-height: 1.3;
  animation: pop-in .12s ease-out;
}
.pop { flex-direction: column; align-items: stretch; width: 300px; padding: 10px; gap: 8px; }
.row { display: flex; align-items: center; gap: 6px; }
.grow { flex: 1; }
button { cursor: pointer; border: 0; font: inherit; color: inherit; background: none; }
.dot { width: 20px; height: 20px; border-radius: 50%; border: 2px solid transparent; padding: 0; }
.dot:hover, .dot:focus-visible { transform: scale(1.15); }
.dot.on { border-color: #f9fafb; }
.dot.yellow { background: #facc15; } .dot.green { background: #4ade80; }
.dot.blue { background: #60a5fa; } .dot.pink { background: #f472b6; }
.dot.orange { background: #fb923c; } .dot.purple { background: #a78bfa; }
.dot.red { background: #f87171; } .dot.teal { background: #2dd4bf; }
.bar .dot { width: 18px; height: 18px; }
.sep { width: 1px; height: 18px; background: #4b5563; }
.text { padding: 3px 8px; border-radius: 6px; font-weight: 600; }
.text:hover, .icon:hover { background: #374151; }
.icon { padding: 3px 6px; border-radius: 6px; font-size: 14px; }
textarea {
  width: 100%; resize: vertical; min-height: 70px; border-radius: 8px; border: 1px solid #4b5563;
  background: #111827; color: #f9fafb; padding: 8px; font-size: 13px; line-height: 1.4; outline: none;
}
textarea:focus { border-color: #60a5fa; }
.status { font-size: 11px; color: #9ca3af; min-height: 13px; }
/* Notes beside the text, in the left margin, so nothing sits on top of the words. */
.marker {
  position: fixed; width: 20px; height: 20px; border-radius: 50%; padding: 0; font-size: 11px;
  background: #fff7ed; box-shadow: 0 1px 4px rgba(0,0,0,.3); line-height: 20px; text-align: center;
}
.marker:hover { transform: scale(1.15); }
.card {
  position: fixed; display: block; text-align: left; padding: 6px 8px 6px 9px; border-radius: 8px;
  background: #fffbeb; color: #1f2937; font-size: 12px; line-height: 1.4; box-shadow: 0 1px 6px rgba(0,0,0,.18);
  border-left: 3px solid #facc15; max-height: 88px; overflow: hidden; white-space: pre-wrap; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical;
}
.card:hover { box-shadow: 0 2px 10px rgba(0,0,0,.3); }
.card.green { border-left-color: #4ade80; } .card.blue { border-left-color: #60a5fa; } .card.pink { border-left-color: #f472b6; }
.card.orange { border-left-color: #fb923c; } .card.purple { border-left-color: #a78bfa; } .card.red { border-left-color: #f87171; } .card.teal { border-left-color: #2dd4bf; }
.addnote { align-self: flex-start; }
.toast { left: 50%; bottom: 24px; transform: translateX(-50%); padding: 8px 12px; gap: 12px; }
.toast .text { color: #93c5fd; }
@keyframes pop-in { from { opacity: 0; transform: translateY(4px); } }
.toast { animation: none; }
`;
