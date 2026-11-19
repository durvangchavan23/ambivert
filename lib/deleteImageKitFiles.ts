const BULK_DELETE_URL = "https://api.imagekit.io/v1/files/batch/deleteByFileIds";
const MAX_FILES_PER_REQUEST = 100;

// Best effort: logs failures but never throws, so a media cleanup problem
// can't break the request that already deleted the data from the DB
export async function deleteImageKitFiles(fileIds: string[]): Promise<void> {
  const ids = fileIds.filter(Boolean);
  if (ids.length === 0) return;

  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!privateKey) {
    console.error("deleteImageKitFiles: IMAGEKIT_PRIVATE_KEY is missing");
    return;
  }
  
// ImageKit uses basic auth: private key as username, empty password
  const authorization = `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}`;

  for (let i = 0; i < ids.length; i += MAX_FILES_PER_REQUEST) {
    const chunk = ids.slice(i, i + MAX_FILES_PER_REQUEST);

    try {
      const res = await fetch(BULK_DELETE_URL, {
        method: "POST",
        headers: {
          Authorization: authorization,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ fileIds: chunk }),
      });

      if (!res.ok) {
        console.error("ImageKit delete failed:", res.status, await res.text());
      } else if (res.status === 207) {
        // some files were deleted, some were not
        const body = await res.json();
        console.error("ImageKit partial delete:", body.errors);
      }
    } catch (error) {
      console.error("ImageKit delete request error:", error);
    }
  }
}