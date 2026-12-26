#include "GifEncoder.h"

#include <jni.h>

#include <memory>

extern "C" JNIEXPORT jlong JNICALL
Java_dev_zaveqo_zaveqoutils_NativeGifEncoder_nativeOpen(
	JNIEnv* env,
	jobject,
	jstring outputPath,
	jint width,
	jint height
) {
	const char* path = env->GetStringUTFChars(outputPath, nullptr);
	if (!path) return 0;
	auto encoder = std::make_unique<GifEncoder>(path, width, height);
	env->ReleaseStringUTFChars(outputPath, path);
	if (!encoder->isOpen()) return 0;
	return reinterpret_cast<jlong>(encoder.release());
}

extern "C" JNIEXPORT jboolean JNICALL
Java_dev_zaveqo_zaveqoutils_NativeGifEncoder_nativeAddFrame(
	JNIEnv* env,
	jobject,
	jlong handle,
	jobject buffer,
	jint width,
	jint height,
	jlong timestampMs
) {
	auto* encoder = reinterpret_cast<GifEncoder*>(handle);
	if (!encoder || !buffer || width <= 0 || height <= 0) return JNI_FALSE;
	auto* pixels = static_cast<const uint8_t*>(env->GetDirectBufferAddress(buffer));
	const jlong capacity = env->GetDirectBufferCapacity(buffer);
	const jlong required = static_cast<jlong>(width) * height * 4;
	if (!pixels || capacity < required) return JNI_FALSE;
	return encoder->addFrame(
		pixels,
		width * 4,
		static_cast<int64_t>(timestampMs),
		true
	) ? JNI_TRUE : JNI_FALSE;
}

extern "C" JNIEXPORT jboolean JNICALL
Java_dev_zaveqo_zaveqoutils_NativeGifEncoder_nativeFinish(
	JNIEnv*,
	jobject,
	jlong handle,
	jlong endTimestampMs
) {
	std::unique_ptr<GifEncoder> encoder(reinterpret_cast<GifEncoder*>(handle));
	if (!encoder) return JNI_FALSE;
	return encoder->finish(static_cast<int64_t>(endTimestampMs)) ? JNI_TRUE : JNI_FALSE;
}

extern "C" JNIEXPORT void JNICALL
Java_dev_zaveqo_zaveqoutils_NativeGifEncoder_nativeAbort(
	JNIEnv*,
	jobject,
	jlong handle
) {
	delete reinterpret_cast<GifEncoder*>(handle);
}
