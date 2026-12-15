import os, shutil
res = "src-tauri/gen/android/app/src/main/res/drawable-xhdpi"
os.makedirs(res, exist_ok=True)
shutil.copy2("src-tauri/android-tv-overlay/tv_banner.png", res + "/tv_banner.png")
shutil.copy2("src-tauri/android-tv-overlay/tv-AndroidManifest.xml", "src-tauri/gen/android/app/src/main/AndroidManifest.xml")
g_path = "src-tauri/gen/android/app/build.gradle.kts"
g = open(g_path).read().replace('applicationId = "com.teledrive.app"', 'applicationId = "com.teledrive.tv"')
open(g_path, "w").write(g)
s_path = "src-tauri/gen/android/app/src/main/res/values/strings.xml"
if os.path.exists(s_path):
    s = open(s_path).read().replace(">TeleDrive<", ">TeleFlix<")
    open(s_path, "w").write(s)
print("TELEFLIX TV OVERLAY APPLIED")
