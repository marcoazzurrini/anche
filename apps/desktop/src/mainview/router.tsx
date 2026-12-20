/**
 * The pages of the app and their addresses.
 *
 * The window loads from a views:// URL, where only the part after # can
 * change without leaving the page, so addresses live there.
 */
import { createHashHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { Add, Browse, Stats, Settings, ImportPage } from "./Library.tsx";
import { Practice, Review } from "./Review.tsx";
import { DeckPage } from "./decks/DeckPage.tsx";
import { DecksPage } from "./decks/DecksPage.tsx";
import { AppShell } from "./shell/AppShell.tsx";

const rootRoute = createRootRoute({ component: AppShell });
const getParentRoute = () => rootRoute;

const routeTree = rootRoute.addChildren([
	createRoute({ getParentRoute, path: "/", component: DecksPage }),
	createRoute({ getParentRoute, path: "/decks/$deckId", component: DeckPage }),
	createRoute({ getParentRoute, path: "/practice/$deckId", component: Practice }),
	createRoute({ getParentRoute, path: "/starters", component: () => <ImportPage starters /> }),
	createRoute({ getParentRoute, path: "/import", component: ImportPage }),
	createRoute({ getParentRoute, path: "/review/$deckId", component: Review }),
	createRoute({ getParentRoute, path: "/add", component: Add }),
	createRoute({ getParentRoute, path: "/browse", component: Browse }),
	createRoute({ getParentRoute, path: "/stats", component: Stats }),
	createRoute({ getParentRoute, path: "/settings", component: Settings }),
]);

export const router = createRouter({ routeTree, history: createHashHistory() });

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
