import React from 'react'

interface PropsWithChildren {
  children: React.ReactNode;
}

function DefaultLayout({children}: PropsWithChildren) {
  return (
    <div className="adm-content">
      {children}
    </div>
  );
}

export {DefaultLayout as default};
