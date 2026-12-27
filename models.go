package main

// Type aliases re-export internal/models types under package main so that
// Wails generates TypeScript bindings in the "main" namespace, keeping the
// frontend unchanged after the backend package restructure.
import models "yv/internal/models"

type (
	Shortcut      = models.Shortcut
	Project       = models.Project
	PostCommand   = models.PostCommand
	CommandConfig = models.CommandConfig
	CommandResult = models.CommandResult
	ProcessStats  = models.ProcessStats
	ResourceStats = models.ResourceStats
	EnvVar        = models.EnvVar
	Environment   = models.Environment
	ProjectEnvs   = models.ProjectEnvs

	ScanHit      = models.ScanHit
	ScanResult   = models.ScanResult
	ImportRecord = models.ImportRecord

	Settings           = models.Settings
	MetricsQuery       = models.MetricsQuery
	MetricsPoint       = models.MetricsPoint
	MetricsSeries      = models.MetricsSeries
	MetricsResult      = models.MetricsResult
	FrequencyPoint     = models.FrequencyPoint
	FrequencySeries    = models.FrequencySeries
	FrequencyResult    = models.FrequencyResult
	ActivityDay        = models.ActivityDay
	ActivityHeatmap    = models.ActivityHeatmap
	MetricsStorageInfo = models.MetricsStorageInfo

	PeerInfo     = models.PeerInfo
	SharePayload = models.SharePayload
	ShareOffer   = models.ShareOffer

	UpdateState = models.UpdateState

	Board             = models.Board
	BoardElement      = models.BoardElement
	BoardRelation     = models.BoardRelation
	BoardPoint        = models.BoardPoint
	BoardPort         = models.BoardPort
	BoardRoute        = models.BoardRoute
	Transform         = models.Transform
	TransformOp       = models.TransformOp
	Workflow          = models.Workflow
	Packet            = models.Packet
	BoardSnapshot     = models.BoardSnapshot
	BoardImportResult = models.BoardImportResult
	CustomComponent   = models.CustomComponent
	IconPick          = models.IconPick

	ComponentVersion   = models.ComponentVersion
	VersionedComponent = models.VersionedComponent
)
