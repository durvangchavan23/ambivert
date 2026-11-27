import SideNavbar from "@/components/Navbar/SideNavbar";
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
