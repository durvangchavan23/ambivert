"use client";
import AllPostContainer from '@/components/Post/AllPostContainer';
import React from 'react'

function AllPosts() {
  return (
    <div className="w-full">
      <div className="mb-5 pt-6 text-center">
        <h1 className="text-2xl font-bold sm:text-3xl">
          All Posts
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Discover photos and moments the community is sharing.
        </p>
      </div>

      <AllPostContainer />
    </div>
  );
}

export default AllPosts