import EditProfileCard from "@/components/Edit/EditProfileCard";
import SideNavbar from "@/components/Navbar/SideNavbar";
import PostUploadCard from "@/components/Post/PostUploadCard";
import TweetUpdate from "@/components/Tweet/TweetUpdate";
import TweetUpload from "@/components/Tweet/TweetUpload";

export default function Home() {
  return (
    <>
      {/* <div className="flex w-full"> */}
      <div>
        {/* <SideNavbar /> */}

        <EditProfileCard />
      </div>
    </>
  );
}
