import mongoose, { Schema, Model, Types } from "mongoose";

// max playlists one user can create
export const MAX_PLAYLISTS_PER_USER = 15;

// created automatically the first time a user saves something
export const DEFAULT_PLAYLIST_NAME = "saved";

export interface IPlaylist {
    owner: Types.ObjectId;
    name: string;
    createdAt?: Date;
    updatedAt?: Date;
}

const playlistSchema = new Schema<IPlaylist>(
    {
        owner: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        name: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
            maxlength: 50,
        },
    },
    {
        timestamps: true,
    }
);

// A user cannot have two playlists with the same name,
// "New" and "new" count as the same name. Different users can reuse a name.
// This index also finds all playlists of a user.
playlistSchema.index(
    { owner: 1, name: 1 },
    {
        unique: true,
        collation: { locale: "en", strength: 2 },
    }
);

const Playlist: Model<IPlaylist> =
    mongoose.models.Playlist ||
    mongoose.model<IPlaylist>("Playlist", playlistSchema);

export default Playlist;