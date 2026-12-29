import React from "react";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";

const TOOLBAR_MODULES = {
  toolbar: [
    ["bold", "italic", "underline", "strike"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link"],
    ["clean"],
  ],
};

export default function AdminRichTextEditor({ value, onChange, placeholder = "Write here..." }) {
  const handleChange = (html) => {
    const normalized = html === "<p><br></p>" ? "" : html;
    onChange(normalized);
  };

  return (
    <div className="rich-text-editor-admin border-2 border-white">
      <ReactQuill
        theme="snow"
        value={value || ""}
        onChange={handleChange}
        modules={TOOLBAR_MODULES}
        placeholder={placeholder}
      />
    </div>
  );
}
