import { BrowserWindow } from "electrobun/main";

// Constructing a BrowserWindow opens it; the app needs no reference to it yet.
// oxlint-disable-next-line no-new
new BrowserWindow({
	title: "Anche",
	url: "views://mainview/index.html",
	titleBarStyle: "hiddenInset",
	frame: { width: 1280, height: 800, x: 120, y: 80 },
});
