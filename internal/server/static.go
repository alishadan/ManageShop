package server

// Static file handler for the frontend.

import (
	"net/http"
	"path/filepath"
)

// staticHandler serves the frontend. "/" maps to main.html.
func staticHandler(appDir string) http.Handler {
	files := http.FileServer(http.Dir(appDir))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			w.Header().Set("Cache-Control", "no-store")
			http.ServeFile(w, r, filepath.Join(appDir, "main.html"))
			return
		}
		// Keep development simple: always revalidate HTML, CSS and JS.
		w.Header().Set("Cache-Control", "no-store")
		files.ServeHTTP(w, r)
	})
}
