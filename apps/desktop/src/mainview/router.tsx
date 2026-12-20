/**
 * The pages of the app and their addresses.
 *
 * The window loads from a views:// URL, where only the part after # can
 * change without leaving the page, so addresses live there.
 */
import { createHashHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { Placeholder } from "./Placeholder.tsx";
import { DeckPage } from "./decks/DeckPage.tsx";
import { DecksPage } from "./decks/DecksPage.tsx";
import { AppShell } from "./shell/AppShell.tsx";

const rootRoute = createRootRoute({ component: AppShell });
const getParentRoute = () => rootRoute;

const routeTree = rootRoute.addChildren([
	createRoute({ getParentRoute, path: "/", component: DecksPage }),
	createRoute({ getParentRoute, path: "/decks/$deckId", component: DeckPage }),
	// Later work replaces these placeholders with the real screens.
	createRoute({ getParentRoute, path: "/review/$deckId", component: () => <Placeholder title="Review" /> }),
	createRoute({ getParentRoute, path: "/add", component: () => <Placeholder title="Add" /> }),
	createRoute({ getParentRoute, path: "/browse", component: () => <Placeholder title="Browse" /> }),
	createRoute({ getParentRoute, path: "/stats", component: () => <Placeholder title="Stats" /> }),
	createRoute({ getParentRoute, path: "/settings", component: () => <Placeholder title="Settings" /> }),
]);

export const router = createRouter({ routeTree, history: createHashHistory() });

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
