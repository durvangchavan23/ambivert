"use client";
import SideNavbar from '@/components/Navbar/SideNavbar';
import AllPostContainer from '@/components/Post/AllPostContainer';
import React from 'react'

function AllPosts() {
  return (
    <div className="w-full min-h-screen">
      <AllPostContainer />
    </div>
  )
}

export default AllPosts