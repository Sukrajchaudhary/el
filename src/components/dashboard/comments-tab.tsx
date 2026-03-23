"use client";

import { useEffect, useState } from "react";
import { SocialComment, SocialPost } from "@/lib/dynamodb";
import { getPostsByUser, getCommentsByPost, addComment } from "@/lib/api-client";
import { getCurrentUser } from "aws-amplify/auth";

export default function CommentsTab() {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [selectedPost, setSelectedPost] = useState<SocialPost | null>(null);
  const [comments, setComments] = useState<SocialComment[]>([]);
  const [commentContent, setCommentContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      try {
        const user = await getCurrentUser();
        const uid = user.username || user.userId || "";
        const userPosts = await getPostsByUser(uid);
        setPosts(userPosts);
      } catch (error) {
        console.error("Failed to load posts:", error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  const handleSelectPost = async (post: SocialPost) => {
    setSelectedPost(post);
    try {
      const postComments = await getCommentsByPost(post.postId);
      setComments(postComments);
    } catch (error) {
      console.error("Failed to load comments:", error);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || !commentContent.trim()) return;

    try {
      setSubmitting(true);
      await addComment(selectedPost.postId, commentContent.trim());
      const updatedComments = await getCommentsByPost(selectedPost.postId);
      setComments(updatedComments);
      setCommentContent("");
    } catch (error) {
      console.error("Failed to add comment:", error);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="text-gray-500">Loading posts...</div>;
  }

  return (
    <div className="grid grid-cols-3 gap-6">
      {/* Posts List */}
      <div>
        <h2 className="text-lg font-bold text-gray-900 mb-4">Your Posts</h2>
        <div className="space-y-3 max-h-96 overflow-y-auto">
          {posts.length === 0 ? (
            <div className="text-gray-500 text-sm">No posts yet</div>
          ) : (
            posts.map((post) => (
              <button
                key={post.postId}
                onClick={() => handleSelectPost(post)}
                className={`w-full text-left p-3 rounded-lg border transition ${
                  selectedPost?.postId === post.postId
                    ? "bg-indigo-50 border-indigo-300"
                    : "bg-white border-gray-200 hover:border-gray-300"
                }`}
              >
                <p className="text-sm text-gray-900 truncate">{post.content}</p>
                <p className="text-xs text-gray-500 mt-1">{post.commentsCount} comments</p>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Comments */}
      <div className="col-span-2">
        {selectedPost ? (
          <>
            <div className="bg-white rounded-lg p-6 border border-gray-200 mb-6">
              <h3 className="font-bold text-gray-900 mb-2">Post</h3>
              <p className="text-gray-900">{selectedPost.content}</p>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-4">
              Comments ({comments.length})
            </h3>

            <form onSubmit={handleAddComment} className="bg-white rounded-lg p-4 border border-gray-200 mb-6">
              <textarea
                value={commentContent}
                onChange={(e) => setCommentContent(e.target.value)}
                placeholder="Add a comment..."
                disabled={submitting}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:bg-gray-100 text-sm"
              />
              <div className="mt-3 flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:bg-gray-400 text-sm font-medium"
                >
                  {submitting ? "Adding..." : "Add Comment"}
                </button>
              </div>
            </form>

            <div className="space-y-3">
              {comments.length === 0 ? (
                <div className="text-gray-500 text-sm">No comments yet</div>
              ) : (
                comments.map((comment) => (
                  <div key={comment.commentId} className="bg-white rounded-lg p-4 border border-gray-200">
                    <p className="text-sm text-gray-900">{comment.content}</p>
                    <p className="text-xs text-gray-500 mt-2">
                      {new Date(comment.createdAt).toLocaleDateString()} • ❤️ {comment.likesCount}
                    </p>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <div className="bg-white rounded-lg p-8 text-center text-gray-500">
            Select a post to view comments
          </div>
        )}
      </div>
    </div>
  );
}
