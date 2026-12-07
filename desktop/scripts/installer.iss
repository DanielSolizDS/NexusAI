[Setup]
AppId={{91C12BD6-7A3C-4DCB-93D7-67DB3318FAC4}
AppName=NexusAI Desktop
AppVersion=0.1.0
AppPublisher=NexusAI
AppPublisherURL=https://github.com/DanielSolizDS/NexusAI
DefaultDirName={localappdata}\Programs\NexusAI
DefaultGroupName=NexusAI
DisableProgramGroupPage=yes
UninstallDisplayIcon={app}\NexusAI.exe
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\portable-output
OutputBaseFilename=NexusAI-Setup-x64
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "..\portable-output\NexusAI\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\NexusAI"; Filename: "{app}\NexusAI.exe"
Name: "{userdesktop}\NexusAI"; Filename: "{app}\NexusAI.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\NexusAI.exe"; Description: "{cm:LaunchProgram,NexusAI}"; Flags: nowait postinstall skipifsilent
