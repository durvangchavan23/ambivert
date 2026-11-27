import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest, { params }: { params: { contenttype: string; id: string } }) {
    return NextResponse.json({ message: `Toggling follow for ${params.contenttype} with ID ${params.id}` });
}