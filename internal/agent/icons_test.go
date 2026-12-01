package agent

import "testing"

// Kimi Code's bare ids (no "Kimi" in the name) are still Moonshot's; the
// k3 boundary keeps other makers' k3-prefixed ids out.
func TestModelIcon(t *testing.T) {
	for _, c := range []struct{ model, want string }{
		{"k3", "kimi"},
		{"k3-256k", "kimi"},
		{"k3.1-pro", "kimi"},
		{"k3.1-pro-highspeed", "kimi"},
		{"kimi-for-coding", "kimi"},
		{"vendor/k3.1-pro", "kimi"},
		{"gpt-5", "openai"},
		{"k3s", ""},
		{"k30b", ""},
		{"LLM360/K2-Think", ""},
		{"unknown-model", ""},
	} {
		if got := ModelIcon(c.model); got != c.want {
			t.Errorf("ModelIcon(%q) = %q, want %q", c.model, got, c.want)
		}
	}
}
