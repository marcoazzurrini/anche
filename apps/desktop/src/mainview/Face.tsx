import { CodeBlock } from "./CodeBlock.tsx";
import { useQuery } from "@tanstack/react-query";
import { collection } from "./collection.ts";
function Media({ file }: { file: string }) {
	const { data } = useQuery({ queryKey: ["media", file], queryFn: () => collection.media({ key: file }), gcTime: 0 });
	if (!data) return <span>{data === null ? "Media unavailable" : "Loading media…"}</span>;
	if (/\.(png|jpeg|jpg|webp|gif)$/.test(file))
		return <img src={data} alt="Card attachment" style={{ maxWidth: "100%", maxHeight: 360 }} />;
	if (/\.(webm|mp4)$/.test(file)) return <video controls src={data} style={{ maxWidth: "100%" }} />;
	return <audio controls src={data} />;
}
export function Face({ text }: { text: string }) {
	return (
		<>
			{text
				.split(/(\[media:[a-f0-9]{64}\.\w+\]|```[\s\S]*?```|\*\*[^*]+\*\*|(?<!\w)\*(?=\S)[^*\n]+(?<!\s)\*(?!\w))/g)
				.map((part, i, parts) => {
					const key = part.slice(0, 12) + i;
					if (/^\[media:[a-f0-9]{64}\.\w+\]$/.test(part)) return <Media key={key} file={part.slice(7, -1)} />;
					if (part.startsWith("```") && part.length >= 6)
						return <CodeBlock key={key} source={part.slice(3, -3)} />;
					if (part.startsWith("**") && part.endsWith("**")) return <strong key={key}>{part.slice(2, -2)}</strong>;
					if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
						return <em key={key}>{part.slice(1, -1)}</em>;
					// The panel provides its own spacing in pre-wrapped prose.
					if (parts[i - 1]?.startsWith("```")) part = part.replace(/^(?:[ \t]*\r?\n)+/, "");
					if (parts[i + 1]?.startsWith("```")) part = part.replace(/(?:\r?\n[ \t]*)+$/, "");
					return part;
				})}
		</>
	);
}
