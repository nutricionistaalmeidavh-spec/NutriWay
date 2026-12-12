#ifndef SourceDir
  #error SourceDir is required
#endif
#ifndef ReleaseVersion
  #error ReleaseVersion is required
#endif

[Setup]
AppId=ArtiSys.NutriWay
AppName=NutriWay
AppVersion={#ReleaseVersion}
AppPublisher=ArtiSys
DefaultDirName={localappdata}\Programs\NutriWay
DefaultGroupName=NutriWay
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableProgramGroupPage=yes
CloseApplications=yes
RestartApplications=no
OutputBaseFilename=NutriWay-{#ReleaseVersion}-windows-x64-setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\NutriWay"; Filename: "{app}\NutriWay.exe"
Name: "{autodesktop}\NutriWay"; Filename: "{app}\NutriWay.exe"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na área de trabalho"; Flags: unchecked

[Run]
Filename: "{app}\NutriWay.exe"; Description: "Abrir NutriWay"; Flags: nowait postinstall skipifsilent

[Messages]
WelcomeLabel2=Instalação do NutriWay. Antes de atualizar, crie um backup clínico cifrado pelo sistema. O instalador não exclui o banco clínico local.
