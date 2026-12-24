//go:build linux && cgo

// wayfinder-maps-webview is the Linux native-window helper. The main binary
// stays pure Go so status/lint/serve run on headless machines; everything that
// needs webkit2gtk lives here, exec'd from the same directory. It answers
// these calls:
//
//	wayfinder-maps-webview --version              print the version
//	wayfinder-maps-webview --check                exit 0 (loading it is the check)
//	wayfinder-maps-webview --pick-folder          print a chosen folder, or nothing
//	wayfinder-maps-webview --save-file <path>     print a chosen save path, or nothing
//	wayfinder-maps-webview --window <url> <title> open the native window
package main

/*
#cgo pkg-config: gtk+-3.0 webkit2gtk-4.1
#include <gtk/gtk.h>
#include <webkit2/webkit2.h>
#include <stdlib.h>

static char* wf_pick_folder(void) {
	GtkWidget *dlg = gtk_file_chooser_dialog_new("Choose a folder", NULL,
		GTK_FILE_CHOOSER_ACTION_SELECT_FOLDER,
		"_Cancel", GTK_RESPONSE_CANCEL, "_Open", GTK_RESPONSE_ACCEPT, NULL);
	char *out = NULL;
	if (gtk_dialog_run(GTK_DIALOG(dlg)) == GTK_RESPONSE_ACCEPT)
		out = gtk_file_chooser_get_filename(GTK_FILE_CHOOSER(dlg));
	gtk_widget_destroy(dlg);
	while (g_main_context_iteration(NULL, FALSE));
	return out;
}

static char* wf_save_file(const char *dir, const char *name) {
	GtkWidget *dlg = gtk_file_chooser_dialog_new("Export image", NULL,
		GTK_FILE_CHOOSER_ACTION_SAVE,
		"_Cancel", GTK_RESPONSE_CANCEL, "_Save", GTK_RESPONSE_ACCEPT, NULL);
	gtk_file_chooser_set_do_overwrite_confirmation(GTK_FILE_CHOOSER(dlg), TRUE);
	gtk_file_chooser_set_current_folder(GTK_FILE_CHOOSER(dlg), dir);
	gtk_file_chooser_set_current_name(GTK_FILE_CHOOSER(dlg), name);
	char *out = NULL;
	if (gtk_dialog_run(GTK_DIALOG(dlg)) == GTK_RESPONSE_ACCEPT)
		out = gtk_file_chooser_get_filename(GTK_FILE_CHOOSER(dlg));
	gtk_widget_destroy(dlg);
	while (g_main_context_iteration(NULL, FALSE));
	return out;
}

static void wf_window(const char *url, const char *title) {
	GtkWidget *win = gtk_window_new(GTK_WINDOW_TOPLEVEL);
	gtk_window_set_title(GTK_WINDOW(win), title);
	gtk_window_set_default_size(GTK_WINDOW(win), 1120, 820);
	GtkWidget *wv = webkit_web_view_new();
	gtk_container_add(GTK_CONTAINER(win), wv);
	webkit_web_view_load_uri(WEBKIT_WEB_VIEW(wv), url);
	g_signal_connect(win, "destroy", G_CALLBACK(gtk_main_quit), NULL);
	gtk_widget_show_all(win);
	gtk_main();
}
*/
import "C"

import (
	"fmt"
	"os"
	"path/filepath"
	"unsafe"

	"github.com/RamsesKools/wayfinder-maps/internal/version"
)

func main() {
	args := os.Args[1:]
	if len(args) == 0 {
		fmt.Fprintln(os.Stderr, "usage: wayfinder-maps-webview --version | --check | --pick-folder | --save-file <path> | --window <url> [title]")
		os.Exit(2)
	}
	switch args[0] {
	case "--version":
		fmt.Println(version.String("wayfinder-maps-webview"))
	case "--check":
		// Reaching main means the dynamic linker found webkit2gtk.
		os.Exit(0)
	case "--pick-folder":
		if C.gtk_init_check(nil, nil) == 0 {
			os.Exit(1) // no display
		}
		p := C.wf_pick_folder()
		if p != nil {
			fmt.Println(C.GoString(p))
			C.free(unsafe.Pointer(p))
		}
	case "--save-file":
		if len(args) < 2 {
			os.Exit(2)
		}
		if C.gtk_init_check(nil, nil) == 0 {
			fmt.Fprintln(os.Stderr, "wayfinder-maps-webview: no display")
			os.Exit(1)
		}
		cdir, cname := C.CString(filepath.Dir(args[1])), C.CString(filepath.Base(args[1]))
		defer C.free(unsafe.Pointer(cdir))
		defer C.free(unsafe.Pointer(cname))
		if p := C.wf_save_file(cdir, cname); p != nil {
			fmt.Println(C.GoString(p))
			C.free(unsafe.Pointer(p))
		}
	case "--window":
		if len(args) < 2 {
			os.Exit(2)
		}
		title := "wayfinder-maps"
		if len(args) > 2 {
			title = args[2]
		}
		if C.gtk_init_check(nil, nil) == 0 {
			fmt.Fprintln(os.Stderr, "wayfinder-maps-webview: no display")
			os.Exit(1)
		}
		curl, ctitle := C.CString(args[1]), C.CString(title)
		defer C.free(unsafe.Pointer(curl))
		defer C.free(unsafe.Pointer(ctitle))
		C.wf_window(curl, ctitle)
	default:
		os.Exit(2)
	}
}
