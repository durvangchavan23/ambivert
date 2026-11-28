import SideNavbar from "@/components/Navbar/SideNavbar";
import TweetUpdate from "@/components/Tweet/TweetUpdate";
import TweetUpload from "@/components/Tweet/TweetUpload";

export default function Home() {
  return (
    <>
      <div className="flex w-full">
        <SideNavbar />

        <TweetUpload />
      </div>
    </>
  );
}
