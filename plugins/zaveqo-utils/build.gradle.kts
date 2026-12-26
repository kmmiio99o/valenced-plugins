import java.util.Properties
import org.gradle.api.tasks.Exec

val nativeResourceRoot = layout.buildDirectory.dir("generated/plugin-resources")
val ndkAbis = listOf(
	"arm64-v8a" to ("aarch64-linux-android24" to "aarch64-linux-android"),
	"x86_64" to ("x86_64-linux-android24" to "x86_64-linux-android"),
)

fun findAndroidNdk(): File {
	for (key in listOf("ANDROID_NDK_HOME", "ANDROID_NDK_ROOT", "NDK_HOME", "NDK_ROOT")) {
		System.getenv(key)?.takeIf(String::isNotBlank)?.let { path ->
			File(path).takeIf { File(it, "toolchains/llvm/prebuilt").isDirectory }?.let {
				return it
			}
		}
	}

	val sdk = sequenceOf(
		System.getenv("ANDROID_SDK_ROOT"),
		System.getenv("ANDROID_HOME"),
	).filterNotNull().map(::File).firstOrNull(File::isDirectory)
		?: rootProject.file("local.properties").takeIf(File::isFile)?.let { propertiesFile ->
			Properties().apply {
				propertiesFile.inputStream().use { load(it) }
			}.getProperty("sdk.dir")?.let(::File)
		}
		?: File(System.getProperty("user.home"), "Android/Sdk")

	val ndkRoot = File(sdk, "ndk")
	return ndkRoot.listFiles()
		?.filter(File::isDirectory)
		?.maxByOrNull(File::getName)
		?: File(sdk, "ndk-bundle").takeIf(File::isDirectory)
		?: error("Android NDK is required to build the Zaveqo Utils GIF encoder")
}

val nativeTasks = ndkAbis.map { (abi, target) ->
	val taskName = "buildMp4GifNative${abi.replace("-", "").replaceFirstChar(Char::uppercase)}"
	tasks.register<Exec>(taskName) {
		val output = nativeResourceRoot.map {
			it.file("native/$abi/libmp4togif.so")
		}
		inputs.files(fileTree("src/main/cpp"))
		inputs.property("cxxRuntime", "static")
		inputs.property("nativeOptimization", "size-gc-strip")
		outputs.file(output)

		doFirst {
			val ndk = findAndroidNdk()
			val hostTag = when {
				System.getProperty("os.name").lowercase().contains("linux") -> "linux-x86_64"
				System.getProperty("os.name").lowercase().contains("mac") &&
					System.getProperty("os.arch") == "aarch64" -> "darwin-arm64"
				System.getProperty("os.name").lowercase().contains("mac") -> "darwin-x86_64"
				System.getProperty("os.name").lowercase().contains("windows") -> "windows-x86_64"
				else -> error("Unsupported host for Android NDK: ${System.getProperty("os.name")}")
			}
			val prebuilt = File(ndk, "toolchains/llvm/prebuilt/$hostTag")
			val compiler = File(prebuilt, "bin/clang++${if (hostTag.startsWith("windows")) ".exe" else ""}")
			require(compiler.isFile) { "Android NDK compiler not found: $compiler" }
			val outputFile = output.get().asFile
			outputFile.parentFile.mkdirs()
			commandLine(
				compiler.absolutePath,
				"--target=${target.first}",
				"--sysroot=${File(prebuilt, "sysroot").absolutePath}",
				"-std=c++17",
				"-Oz",
				"-fvisibility=hidden",
				"-ffunction-sections",
				"-fdata-sections",
				"-fPIC",
				"-shared",
				"-static-libstdc++",
				"-Wl,--gc-sections",
				"-Wl,--strip-all",
				"-Wl,--exclude-libs,ALL",
				"-Wl,--no-undefined",
				"-Wl,-soname,libmp4togif.so",
				"-I${File(prebuilt, "sysroot/usr/include").absolutePath}",
				"-o",
				outputFile.absolutePath,
				"src/main/cpp/GifEncoder.cpp",
				"src/main/cpp/jni.cpp",
				"-L${File(prebuilt, "sysroot/usr/lib/${target.second}/24").absolutePath}",
			)
		}
	}
}

tasks.named("dexJar") {
	dependsOn(nativeTasks)
}
