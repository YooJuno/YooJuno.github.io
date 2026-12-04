---
title: "Jetson CUDA 개발 환경과 CMake"
slug: "jetson-cuda-development"
date: "2026-01-21"
updated: "2026-12-04"
category: "시스템 통합"
tags: [Jetson, CUDA, CMake]
summary: "Jetson에서 CUDA 컴파일러를 선택하고 빌드와 실행 오류를 확인한다."
---

Jetson에서 CUDA를 빌드하려면 보드에 설치된 Jetson Linux(L4T)와 그 버전에 맞는 JetPack부터 확인해야 한다. CUDA가 여러 버전 설치됐다면 셸에서 보이는 `nvcc`와 CMake가 선택한 컴파일러도 함께 본다.

## 1. 설치 상태

```bash
uname -m
cat /etc/nv_tegra_release
dpkg-query -W nvidia-jetpack
nvcc --version
```

`dpkg-query`에서 JetPack 메타패키지가 나오지 않으면 L4T 버전과 개별 설치된 CUDA 패키지를 확인한다. JetPack 구성요소 추가 설치나 Jetson Linux 업그레이드는 설치된 L4T에 해당하는 절차를 따른다. [JetPack 설치 조건](https://docs.nvidia.com/jetson/jetpack/install-setup/index.html).

## 2. CUDA 경로

`nvcc`를 찾지 못하면 설치 여부와 실제 경로부터 확인한다. 필요할 때만 다음과 같이 PATH를 추가한다.

```bash
export PATH="/usr/local/cuda/bin:$PATH"
```

여러 CUDA 버전이 있으면 `readlink -f /usr/local/cuda`와 `command -v nvcc`로 각각의 경로를 확인한다. CMake는 처음 구성할 때 고른 컴파일러 경로를 빌드 디렉터리에 저장한다. 컴파일러를 바꿀 때는 새 빌드 디렉터리에서 설정한다.

## 3. CMake 타깃

예제는 Jetson Orin의 compute capability 8.7에 맞춰 `CUDA_ARCHITECTURES`를 `87`로 설정한다. 다른 GPU에서 빌드할 때는 해당 모델의 값으로 바꾼다. CMake 3.18 이상과 CUDA 컴파일러가 필요하다.

```cmake
cmake_minimum_required(VERSION 3.18)
project(cuda_check LANGUAGES CXX CUDA)

find_package(CUDAToolkit REQUIRED)
add_executable(cuda_check main.cu)
target_compile_features(cuda_check PRIVATE cxx_std_17)
set_target_properties(cuda_check PROPERTIES CUDA_STANDARD 17 CUDA_STANDARD_REQUIRED ON CUDA_ARCHITECTURES 87)
target_link_libraries(cuda_check PRIVATE CUDA::cudart)
```

`main.cu`는 CUDA 장치를 찾아 메모리를 할당한 뒤 해제한다.

```cuda
#include <cuda_runtime.h>
#include <iostream>

int main() {
    int device_count = 0;
    const cudaError_t status = cudaGetDeviceCount(&device_count);
    if (status != cudaSuccess || device_count == 0) {
        std::cerr << "CUDA device unavailable\n";
        return 1;
    }
    void* buffer = nullptr;
    if (cudaMalloc(&buffer, 1024) != cudaSuccess) return 2;
    return cudaFree(buffer) == cudaSuccess ? 0 : 3;
}
```

```bash
cmake -S . -B build-orin -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_CUDA_COMPILER=/usr/local/cuda/bin/nvcc
cmake --build build-orin --parallel 2 --verbose
./build-orin/cuda_check
```

`CMAKE_CUDA_COMPILER`에는 사용할 `nvcc`의 실제 경로를 넣는다. 빌드 로그에서 선택한 컴파일러와 GPU 아키텍처 옵션을 확인할 수 있다. 실행 시 라이브러리 오류가 나면 직접 빌드한 파일에 `ldd ./build-orin/cuda_check`를 실행해 동적 라이브러리의 경로와 `not found`가 뜨는 항목을 확인한다. [CMake FindCUDAToolkit](https://cmake.org/cmake/help/v3.31/module/FindCUDAToolkit.html), [GPU compute capability](https://developer.nvidia.com/cuda-gpus).

## 4. 오류와 성능 점검

| 증상 | 확인 항목 |
| --- | --- |
| CMake가 `nvcc`를 찾지 못함 | Toolkit 설치 경로와 기존 빌드 캐시 |
| 실제 커널 실행 시 `no kernel image` | 빌드한 GPU 아키텍처와 실행 장치 |
| 실행 시 공유 라이브러리를 찾지 못함 | `ldd`에 표시되는 라이브러리 경로와 설치 패키지 |
| 빌드 중 프로세스 종료 | 시스템 메모리, 병렬 작업 수, 남은 저장 공간 |
| 처리 속도 변동 | 전력 모드, 온도, 클럭, 다른 프로세스의 부하 |

장치와 메모리 할당이 확인되면 실제 커널에 테스트 입력을 넣어 결과를 확인한다. 속도는 [전력 모드별 CUDA 실행 시간 측정](/blog/jetson-cuda-power-benchmark)처럼 GPU에 걸린 시간과 복사 및 동기화를 포함한 전체 시간으로 나눠 잰다.
