import { restore } from "./resume.ts";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import "./global.css";
import { ToastProvider } from "@anche/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { collection } from "./collection.ts";

const root = document.getElementById("root");
if (root === null) {
	throw new Error("index.html has no #root element");
}

const queryClient = new QueryClient();

async function mount(element: HTMLElement) {
	const resume = await collection.resume({}).catch(() => null);
	if (resume) {
		restore(resume.review);
		location.hash = resume.path;
	}
	const { router } = await import("./router.tsx");
	createRoot(element).render(
		<StrictMode>
			<QueryClientProvider client={queryClient}>
				<ToastProvider>
					<RouterProvider router={router} />
				</ToastProvider>
			</QueryClientProvider>
		</StrictMode>,
	);
}
void mount(root);
