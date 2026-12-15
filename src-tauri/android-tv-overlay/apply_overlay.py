import os, shutil
res = "src-tauri/gen/android/app/src/main/res/drawable-xhdpi"
os.makedirs(res, exist_ok=True)
shutil.copy2("src-tauri/android-tv-overlay/tv_banner.png", res + "/tv_banner.png")
tv_dir = "src-tauri/gen/android/app/src/tv"
os.makedirs(tv_dir, exist_ok=True)
shutil.copy2("src-tauri/android-tv-overlay/tv-AndroidManifest.xml", tv_dir + "/AndroidManifest.xml")
m_path = "src-tauri/gen/android/app/src/main/AndroidManifest.xml"
m = open(m_path).read()
m = m.replace('<category android:name="android.intent.category.LEANBACK_LAUNCHER" />', '')
open(m_path, "w").write(m)
g_path = "src-tauri/gen/android/app/build.gradle.kts"
g = open(g_path).read()
flavors = '''    flavorDimensions += "device"
    productFlavors {
        create("mobile") { dimension = "device"; resValue("string", "app_name", "TeleDrive"); resValue("string", "main_activity_title", "TeleDrive") }
        create("tv") { dimension = "device"; applicationId = "com.teledrive.tv"; resValue("string", "app_name", "TeleFlix"); resValue("string", "main_activity_title", "TeleFlix") }
    }
'''
if 'flavorDimensions += "device"' not in g:
    g = g.replace("    buildTypes {\n", flavors + "    buildTypes {\n")
open(g_path, "w").write(g)
print("ANDROID TV OVERLAY APPLIED")
