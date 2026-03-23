"use client";

import { useEffect, useState } from "react";
import { SocialPost } from "@/lib/dynamodb";
import { getPostsByUser, createPost } from "@/lib/api-client";
import { getCurrentUser } from "aws-amplify/auth";
import PostForm from "./post-form";

export default function PostsTab() {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      try {
        const user = await getCurrentUser();
        const uid = user.username || user.userId || "";
        const posts = await getPostsByUser(uid);
        setPosts(posts);
      } catch (error) {
        console.error("Failed to load posts:", error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  const handleCreatePost = async (content: string) => {
    try {
      const newPost = await createPost(content);
      setPosts([newPost, ...posts]);
      setShowForm(false);
    } catch (error) {
      console.error("Failed to create post:", error);
    }
  };

  if (loading) {
    return <div className="text-gray-500">Loading posts...</div>;
  }

  return (
    <div>
      <div className="mb-6 flex justify-between items-center">
        <h2 className="text-xl font-bold text-gray-900">Your Posts</h2>
        <button
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
        >
          {showForm ? "Cancel" : "Create Post"}
        </button>
      </div>

      {showForm && <PostForm onSubmit={handleCreatePost} />}

      <div className="space-y-4">
        {posts.length === 0 ? (
          <div className="bg-white rounded-lg p-8 text-center text-gray-500">
            No posts yet. Create your first post!
          </div>
        ) : (
          posts.map((post) => (
            <div key={post.postId} className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <p className="text-gray-900 text-lg">{post.content}</p>
              <div className="mt-4 flex space-x-6 text-sm text-gray-600">
                <span>💬 {post.commentsCount} comments</span>
                <span>❤️ {post.likesCount} likes</span>
                <span>{new Date(post.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
