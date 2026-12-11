package config

import (
	"strings"
	"testing"
)

func validConfig() Config {
	return Config{
		RobotPassword:      "r0bot-Login-Pass",
		DeviceToken:        "d3vice-Token-Value",
		CORSOrigins:        []string{"https://kira.example.com"},
		SupabaseURL:        "https://abc.supabase.co",
		SupabaseServiceKey: "service-key",
	}
}

func TestValidateAcceptsProductionConfig(t *testing.T) {
	if err := validConfig().Validate(); err != nil {
		t.Fatalf("konfigurasi valid ditolak: %v", err)
	}
}

func TestValidateRejects(t *testing.T) {
	cases := []struct {
		name   string
		mutate func(*Config)
		want   string
	}{
		{"password kosong", func(c *Config) { c.RobotPassword = "" }, "ROBOT_PASSWORD wajib"},
		{"password bawaan", func(c *Config) { c.RobotPassword = "kira123" }, "ROBOT_PASSWORD masih memakai"},
		{"password bawaan beda huruf", func(c *Config) { c.RobotPassword = "KIRA123" }, "ROBOT_PASSWORD masih memakai"},
		{"password terlalu pendek", func(c *Config) { c.RobotPassword = "abc1234" }, "ROBOT_PASSWORD minimal"},
		{"token bawaan", func(c *Config) { c.DeviceToken = "change-me-device-token" }, "DEVICE_TOKEN masih memakai"},
		{"token kosong", func(c *Config) { c.DeviceToken = "" }, "DEVICE_TOKEN wajib"},
		{"password sama dengan token", func(c *Config) { c.DeviceToken = c.RobotPassword }, "tidak boleh sama"},
		{"tanpa supabase", func(c *Config) { c.SupabaseURL = "" }, "SUPABASE_URL"},
		{"tanpa cors", func(c *Config) { c.CORSOrigins = nil }, "CORS_ORIGINS wajib"},
		{"cors wildcard", func(c *Config) { c.CORSOrigins = []string{"*"} }, `tidak boleh "*"`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			c := validConfig()
			tc.mutate(&c)
			err := c.Validate()
			if err == nil {
				t.Fatal("seharusnya ditolak, tetapi lolos")
			}
			if !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("pesan error %q tidak memuat %q", err, tc.want)
			}
		})
	}
}

func TestValidateReportsAllProblemsAtOnce(t *testing.T) {
	err := (Config{}).Validate()
	if err == nil {
		t.Fatal("config kosong seharusnya ditolak")
	}
	for _, want := range []string{"ROBOT_PASSWORD", "DEVICE_TOKEN", "SUPABASE_URL", "CORS_ORIGINS"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("error tidak menyebut %s: %v", want, err)
		}
	}
}

func TestSplitHasNoImplicitLocalhostFallback(t *testing.T) {
	if got := split(""); len(got) != 0 {
		t.Fatalf("split kosong harus kosong, dapat %v", got)
	}
}
