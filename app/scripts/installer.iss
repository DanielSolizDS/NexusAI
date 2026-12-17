[Setup]
AppId={{6F0B7E2A-1C4D-4E8B-9A35-7D2C51B0E9F4}
AppName=NexusAI Robo
AppVersion={#AppVersion}
AppPublisher=NexusAI
AppPublisherURL=https://github.com/DanielSolizDS/NexusAI
DefaultDirName={localappdata}\Programs\NexusAI Robo
DisableProgramGroupPage=yes
DisableDirPage=yes
SetupIconFile=..\assets\icon.ico
UninstallDisplayIcon={app}\resources\app\assets\icon.ico
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\out
OutputBaseFilename=NexusAI-Robo-Setup-x64
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "..\out\NexusAI\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\NexusAI Robo"; Filename: "{app}\NexusAI.exe"; IconFilename: "{app}\resources\app\assets\icon.ico"
Name: "{autodesktop}\NexusAI Robo"; Filename: "{app}\NexusAI.exe"; IconFilename: "{app}\resources\app\assets\icon.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\NexusAI.exe"; Description: "{cm:LaunchProgram,NexusAI Robo}"; Flags: nowait postinstall skipifsilent
