import { useState, useRef, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import api from "../api";
import { toast } from "react-toastify";
import * as cls from "../styles/classes"

function Upload() {
  const { token, isStaff } = useAuth();
  const [files, setFiles] = useState([]);
  const [successMessage, setSuccessMessage] = useState("")
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [recentUploads, setRecentUploads] = useState([])
  const inputRef = useRef(null);
  const [deletingDocId, setDeletingDocId] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState(null);

  useEffect(() => {
    (async () => {
      if (!token) {
        return;
      }
      const currentUserEmail = JSON.parse(localStorage.getItem('user')).email
      const formData = new FormData();
      formData.append("email", currentUserEmail)

      const { data } = await api.fetchPdfs(formData, token)
      const documents = data.documents
      setRecentUploads(() => [
        ...documents
      ])
    })();
  }, [token, successMessage])

  if (!token) {
    return (
      <div className="flex flex-col items-center justify-center min-h-full">
        <div className="max-w-lg w-full bg-white rounded-3xl border border-silver p-10 text-center shadow-sm">
          <h1 className="text-2xl font-heading font-bold text-navy mb-3">Upload Documents</h1>
          <p className="text-sm text-grey mb-6">
            Uploading documents requires signing in with your Gettysburg College account.
          </p>
          <a href="/login" className={cls.btnPrimary}>Login</a>
        </div>
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="flex flex-col items-center justify-center min-h-full">
        <div className="max-w-lg w-full bg-white rounded-3xl border border-silver p-10 text-center shadow-sm">
          <h1 className="text-2xl font-heading font-bold text-navy mb-3">Access denied</h1>
          <p className="text-sm text-grey">
            Upload access is restricted to staff members only.
          </p>
        </div>
      </div>
    );
  }

  const addFiles = (newFiles) => {
    if (!newFiles?.length) return;
    const pdfs = Array.from(newFiles).filter(
      (f) => f.type === "application/pdf"
    );
    setFiles((prev) => [
      ...prev,
      ...pdfs.map((file) => ({ id: `${file.name}-${Date.now()}-${Math.random()}`, file })),
    ]);
  };

  const removeFile = (id) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    addFiles(e.dataTransfer.files);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleFileInputChange = (e) => {
    addFiles(e.target.files);
    e.target.value = "";
  };

  const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleUploadToServer = async () => {
    if (!files.length || !token) return;
    setUploadError("");
    setUploading(true);

    try {
      const formData = new FormData();
      const user = localStorage.getItem('user')
      const tempUser = JSON.parse(user)
      const currentUserEmail = tempUser.email
      files.forEach(({ file }) => formData.append("files", file));
      formData.append("email", currentUserEmail)
      const { data } = await api.uploadPdfs(formData, token);
      setSuccessMessage(data?.message)
      setFiles([]);
    } catch (err) {
      setUploadError(err.response?.data?.error || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  //deleting the document that the user has uploaded
  const handleDelete = async (document_id) => {
    if (!document_id || !token) return;

    setDeletingDocId(document_id);

    try {
      const formData = new FormData();
      const currentUserEmail = JSON.parse(localStorage.getItem("user")).email;

      formData.append("email", currentUserEmail);
      formData.append("doc_id", document_id);

      const { data } = await api.deletePdf(formData, token);

      toast.success(data.message);

      setRecentUploads((prev) =>
        prev.filter((doc) => doc.document_id !== document_id)
      );

    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to Delete the Document!");
    } finally {
      setDeletingDocId(null);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-full">
      <div className="w-full max-w-2xl mb-8">
        <h1 className="text-3xl font-heading font-bold text-navy mb-2">Upload Documents</h1>
        <p className="text-sm text-grey">
          Add new committee documents to the knowledge base.
        </p>
      </div>
      <div className="w-full max-w-2xl">
        <div className="w-full max-w-2xl">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-blue-950 mb-2">
              Upload PDFs
            </h2>
            <p className="text-sm text-gray-500 mb-4">
              Select or drop PDF files below. Only PDF files are accepted. Remove
              any file by clicking the cross.
            </p>

            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onClick={() => inputRef.current?.click()}
              className="border-2 border-dashed border-gray-300 rounded-lg px-6 py-10 text-center cursor-pointer transition hover:border-orange-400 hover:bg-orange-50/50"
            >
              <input
                ref={inputRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                onChange={handleFileInputChange}
                className="hidden"
              />
              <p className="text-sm text-gray-500">
                Click or drag PDF files here to add them
              </p>
            </div>

            {files.length > 0 && (
              <>
                <ul className="mt-6 space-y-2">
                  {files.map(({ id, file }) => (
                    <li
                      key={id}
                      className="flex items-center gap-3 px-4 py-3 rounded-lg border border-gray-200 bg-gray-50 text-blue-950"
                    >
                      <span className="flex-1 truncate text-sm font-medium">
                        {file.name}
                      </span>
                      <span className="text-xs text-gray-500 shrink-0">
                        {formatSize(file.size)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(id);
                        }}
                        className="shrink-0 w-8 h-8 flex items-center justify-center rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 transition"
                        aria-label="Remove file from list"
                        title="Remove file from list"
                      >
                        <span className="text-lg leading-none">×</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleUploadToServer}
                    disabled={uploading}
                    className="px-4 py-2.5 bg-orange-500 hover:bg-orange-600 active:scale-[0.98] text-white text-sm font-semibold rounded-lg shadow-sm shadow-orange-200 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {uploading ? "Uploading…" : "Upload"}
                  </button>
                </div>
              </>
            )}


            {uploadError && (
              <p className="mt-4 text-sm text-red-600">{uploadError}</p>
            )}

            {successMessage.length > 0 && (
              <div className="mt-6 pt-4 border-t border-gray-200 text-orange-500 font-bold">
                {successMessage}
              </div>
            )}
          </div>
          {/*  */}
          <div className="mt-6 space-y-3">
            {recentUploads.map((document) => (
              <div
                key={document.document_id}
                className="flex items-center justify-between border border-gray-200 rounded-lg px-4 py-3 bg-gray-50"
              >
                <div className="flex flex-col">
                  <a
                    href={document.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-bold text-blue-950 hover:underline"
                  >
                    {document.filename}
                  </a>

                  <span className="text-xs text-gray-500">
                    Uploaded at: {new Date(document.uploaded_at).toLocaleString()}
                  </span>

                  <span className={`text-xs font-semibold ${
                    document.status.toLowerCase() === 'completed' ? 'text-green-600' :
                    document.status.toLowerCase() === 'processing' ? 'text-yellow-600' :
                    document.status.toLowerCase() === 'failed' ? 'text-red-600' : 'text-gray-500'
                  }`}>
                    Status: {document.status ? document.status.charAt(0).toUpperCase() + document.status.slice(1) : 'Unknown'}
                  </span>
                </div>
                <button
                  onClick={() => {
                    setDocumentToDelete(document);
                    setShowDeleteModal(true);
                  }}
                  disabled={deletingDocId === document.document_id}
                  className="px-3 py-1 text-xs font-semibold text-orange-500 border border-red-200 rounded-md hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {deletingDocId === document.document_id ? "Deleting..." : "Delete"}
                </button>
              </div>
            ))}
          </div>
          {/*  */}
        </div>
      </div>

      {showDeleteModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 my-2">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Confirm Delete</h3>
            <p className="text-sm text-gray-600 mb-4">
              Are you sure you want to delete <b>{documentToDelete?.filename}</b>?
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  handleDelete(documentToDelete.document_id);
                  setShowDeleteModal(false);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-orange-500 rounded-md hover:bg-orange-600"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Upload;
