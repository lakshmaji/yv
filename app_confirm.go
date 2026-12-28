package main

import (
	"context"
	goruntime "runtime"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

// confirm asks before doing something that would lose work, and reports
// whether to go ahead.
func confirm(ctx context.Context, title, message, action string) bool {
	answer, err := wailsRuntime.MessageDialog(ctx, confirmOptions(goruntime.GOOS, title, message, action))
	return err == nil && confirmed(answer, action)
}

// confirmOptions describes the question. Only macOS draws the buttons it is
// given; Windows and Linux draw Yes and No, and take the default by name.
func confirmOptions(goos, title, message, action string) wailsRuntime.MessageDialogOptions {
	o := wailsRuntime.MessageDialogOptions{
		Type:          wailsRuntime.QuestionDialog,
		Title:         title,
		Message:       message,
		Buttons:       []string{action, "Cancel"},
		DefaultButton: "Cancel",
		CancelButton:  "Cancel",
	}
	if goos != "darwin" {
		o.DefaultButton = "No"
	}
	return o
}

// confirmed reports whether the answer was to go ahead: the action's own
// button on macOS, Yes elsewhere.
func confirmed(answer, action string) bool {
	return answer == action || answer == "Yes"
}
