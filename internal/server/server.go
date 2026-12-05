package server

// HTTP layer for EditManageShop: the JSON API under /api/ and the frontend
// files from app/.
//
// New builds the complete handler, including CORS and request logging, so
// main only has to start an http.Server with it.

import (
	"net/http"

	"editmanageshop/internal/database"
)

// New returns the handler for the whole application.
func New(store *database.Store, appDir string) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("/api/", &apiHandler{store: store})
	mux.Handle("/", staticHandler(appDir))

	return withLogging(withCORS(mux))
}
