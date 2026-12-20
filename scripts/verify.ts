/**
 * Runs the full test suite on this machine and records the result on GitHub.
 *
 * CI runs only the fast checks. The end-to-end tests need the real desktop app,
 * so they run here. The result is posted as the `verify/local` commit status,
 * which the `main` branch requires before a pull request can merge.
 *
 * Usage: commit, push the branch, then run `bun run verify`.
 */
import { $ } from "bun";

const STATUS_CONTEXT = "verify/local";

type Outcome = { state: "success"; description: string } | { state: "failure"; description: string };

async function runSuite(): Promise<Outcome> {
	for (const script of ["check", "e2e"]) {
		const { exitCode } = await $`bun run ${script}`.nothrow();
		if (exitCode !== 0) {
			return { state: "failure", description: `bun run ${script} failed` };
		}
	}
	return { state: "success", description: "Fast checks and end-to-end tests passed" };
}

const uncommitted = (await $`git status --porcelain`.text()).trim();
if (uncommitted !== "") {
	process.stderr.write(`Commit or stash these changes first, so the result matches one commit:\n${uncommitted}\n`);
	process.exit(1);
}

const commit = (await $`git rev-parse HEAD`.text()).trim();
const outcome = await runSuite();

const posted = await $`gh api repos/{owner}/{repo}/statuses/${commit} -f state=${outcome.state} -f context=${STATUS_CONTEXT} -f description=${outcome.description}`
	.quiet()
	.nothrow();
if (posted.exitCode !== 0) {
	process.stderr.write(`Could not post the status for ${commit}. Push the branch, then run verify again.\n${posted.stderr.toString()}`);
	process.exit(1);
}

process.stdout.write(`${STATUS_CONTEXT}: ${outcome.state} for ${commit}\n`);
process.exit(outcome.state === "success" ? 0 : 1);
