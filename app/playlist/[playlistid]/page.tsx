import PlaylistPageClient from "@/components/Playlist/PlaylistPageClient";


export const instant = false;

export default async function PlaylistPage({
    params,
}: {
    params: Promise<{ playlistid: string }>;
}) {
    const { playlistid } = await params;

    return <PlaylistPageClient playlistId={playlistid} />;
}