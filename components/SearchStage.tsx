"use client";

import { useState } from "react";
import SearchForm from "./SearchForm";
import SearchLens from "./SearchLens";

// Лупа и форма вместе: фото из формы сразу попадает под лупу.
export default function SearchStage({ children }: { children: React.ReactNode }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  return (
    <div className="grid lg:grid-cols-2 items-start gap-8 lg:gap-14 [&>*]:min-w-0">
      <div>
        {children}
        <SearchLens photo={photo} sent={sent} className="mt-6 w-full max-w-[330px] lg:max-w-[430px] mx-auto" />
      </div>
      <div className="lg:sticky lg:top-28">
        <SearchForm
          onPreview={(url) => {
            setPhoto(url);
            if (url) setSent(false);
          }}
          onSent={() => setSent(true)}
        />
      </div>
    </div>
  );
}
