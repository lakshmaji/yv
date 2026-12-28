package runner

import (
	"slices"
	"strings"
	"testing"
	"testing/synctest"
	"time"
)

func TestLineWriter(t *testing.T) {
	long := strings.Repeat("x", maxLine)
	tests := []struct {
		name  string
		reads []string
		want  []string
	}{
		{name: "a whole line", reads: []string{"hello\r\n"}, want: []string{"hello"}},
		{name: "a line split between reads", reads: []string{"hel", "lo\r\n"}, want: []string{"hello"}},
		{name: "a CRLF split between reads", reads: []string{"a\r", "\n"}, want: []string{"a"}},
		{name: "blank lines are kept", reads: []string{"a\r\n\r\nb\n"}, want: []string{"a", "", "b"}},
		{name: "an unfinished last line", reads: []string{"name? "}, want: []string{"name? "}},
		{name: "a progress bar rewriting its line", reads: []string{"10%\r20%\r30%\r\n"}, want: []string{"10%", "20%", "30%"}},
		{name: "a leading carriage return adds no line", reads: []string{"\r10%\r\n"}, want: []string{"10%"}},
		{name: "a progress bar rewinding with a cursor move", reads: []string{"\x1b[1G10%\x1b[0K\x1b[1G20%\x1b[0K\n"}, want: []string{"10%", "20%"}},
		{name: "the first column by its other spellings", reads: []string{"a\x1b[Gb\x1b[0Gc\n"}, want: []string{"a", "b", "c"}},
		{name: "a cursor move split between reads", reads: []string{"a\x1b[", "1", "Gb\n"}, want: []string{"a", "b"}},
		{name: "a move to a later column does not rewind", reads: []string{"ok \x1b[21G12ms\x1b[11G\n"}, want: []string{"ok 12ms"}},
		{name: "a G of the output's own", reads: []string{"[1G] 1G [0G\n"}, want: []string{"[1G] 1G [0G"}},
		{name: "escapes without a bracket", reads: []string{"\x1bc\x1b(B\x1b7\x1b=up\x1b>\x1b8\n"}, want: []string{"up"}},
		{name: "a device control string", reads: []string{"\x1bP1$r0m\x1b\\ready\n"}, want: []string{"ready"}},
		{name: "an escape split between reads", reads: []string{"\x1b[3", "2mok\x1b[0m\r\n"}, want: []string{"ok"}},
		{name: "a window title", reads: []string{"\x1b]0;npm run dev\x07ready\r\n"}, want: []string{"ready"}},
		{name: "man's bold and underline", reads: []string{"N\bNA\bA _\bfile\r\n"}, want: []string{"NA file"}},
		{name: "a backspaced spinner", reads: []string{"wait |\b", "/\b-\r\n"}, want: []string{"wait -"}},
		{name: "a backspace over a wide character", reads: []string{"é\be\r\n"}, want: []string{"e"}},
		{name: "a backspace with nothing to remove", reads: []string{"\bx\r\n"}, want: []string{"x"}},
		{name: "a line past the limit is cut", reads: []string{long + "y\n"}, want: []string{long, "y"}},
		{name: "but not inside a character", reads: []string{long[1:] + "éy\n"}, want: []string{long[1:] + "é", "y"}},
		{name: "bytes that start no character are cut all the same", reads: []string{strings.Repeat("\x80", maxLine+10) + "\n"}, want: []string{strings.Repeat("\x80", maxLine+4), strings.Repeat("\x80", 6)}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			// A bubble's clock only moves when the test sleeps, so no pause
			// timer can fire between these reads however slow the machine.
			synctest.Test(t, func(t *testing.T) {
				var got []string
				w := newLineWriter(func(s string) { got = append(got, s) })
				for _, r := range tc.reads {
					w.write([]byte(r))
				}
				w.close()
				if !slices.Equal(got, tc.want) {
					t.Errorf("reads %q gave %q, want %q", tc.reads, got, tc.want)
				}
			})
		})
	}
}

func TestLineWriterPause(t *testing.T) {
	type read struct {
		text string
		then time.Duration // how long the output stays quiet after it
	}
	tests := []struct {
		name        string
		reads       []read
		beforeClose []string
		want        []string
	}{
		{
			name:        "a prompt appears once output pauses",
			reads:       []read{{"name? ", partialAfter}},
			beforeClose: []string{"name? "},
			want:        []string{"name? "},
		},
		{
			name:        "reads closer than the pause make one line",
			reads:       []read{{"hel", partialAfter / 2}, {"lo\n", 0}},
			want:        []string{"hello"},
			beforeClose: []string{"hello"},
		},
		{
			name:        "the newline after a shown prompt is not a blank line",
			reads:       []read{{"done", partialAfter}, {"\r\n\r\n", 0}},
			beforeClose: []string{"done", ""},
			want:        []string{"done", ""},
		},
		{
			name:        "a progress line shown in a pause, then rewritten",
			reads:       []read{{"10%\r", partialAfter}, {"20%\r\n", 0}},
			beforeClose: []string{"10%", "20%"},
			want:        []string{"10%", "20%"},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				var got []string
				w := newLineWriter(func(s string) { got = append(got, s) })
				for _, r := range tc.reads {
					w.write([]byte(r.text))
					time.Sleep(r.then)
					synctest.Wait()
				}
				w.mu.Lock()
				before := slices.Clone(got)
				w.mu.Unlock()
				w.close()
				if !slices.Equal(before, tc.beforeClose) {
					t.Errorf("before close: got %q, want %q", before, tc.beforeClose)
				}
				if !slices.Equal(got, tc.want) {
					t.Errorf("after close: got %q, want %q", got, tc.want)
				}
			})
		})
	}
}
