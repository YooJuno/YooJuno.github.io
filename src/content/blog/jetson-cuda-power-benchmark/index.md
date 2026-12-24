---
title: "Jetson 전력 모드별 CUDA 실행 시간 측정"
slug: "jetson-cuda-power-benchmark"
date: "2026-11-23"
updated: "2026-12-04"
createdAt: "2026-11-23T03:35:52+09:00"
category: "시스템 통합"
tags: [Jetson, CUDA, 벤치마크]
summary: "전력 모드마다 CUDA 커널과 전체 처리 시간을 나눠 재고 클럭과 온도를 함께 기록한다."
---

Jetson에서 전력 모드를 바꿔 비교할 때는 커널 시간과 전체 처리 시간을 나눠 재면 병목을 찾기 쉽다. 모드에 표시된 와트 수는 설정을 구분하는 값이므로 실행 중 소비전력과 클럭은 따로 기록한다.

## 측정 범위

| 지표 | 측정 구간 |
| --- | --- |
| 커널 실행 시간 | 같은 CUDA 스트림에서 커널 전후에 이벤트를 기록한다. 종료 이벤트가 완료된 뒤 `cudaEventElapsedTime()`으로 간격을 읽는다. |
| 전체 처리 시간 | 호스트에서 입력 준비부터 결과를 사용할 수 있을 때까지 잰다. 실제 처리 과정에 포함된 복사와 동기화도 측정 범위에 둔다. |

커널 호출은 비동기다. CPU에서 호출 전후를 재면 GPU 작업이 끝나기 전에 타이머가 멈출 수 있다. 아래는 기존 프로그램의 `kernel<<<...>>>` 호출 전후에 이벤트를 넣는 예다. `stream`은 그 커널을 실행하는 CUDA 스트림이다.

```cuda
// 측정 반복 전에 한 번 생성한다.
cudaEvent_t start, stop;
cudaEventCreate(&start);
cudaEventCreate(&stop);

// 측정할 때마다 기록한다.
cudaEventRecord(start, stream);
kernel<<<grid, block, 0, stream>>>(device_input, device_output);
cudaEventRecord(stop, stream);
cudaEventSynchronize(stop);
float elapsed_ms = 0.0f;
cudaEventElapsedTime(&elapsed_ms, start, stop);

// 측정을 모두 마친 뒤 해제한다.
cudaEventDestroy(start);
cudaEventDestroy(stop);
```

실제로 측정할 때는 커널 호출 직후 `cudaGetLastError()`와 각 API의 반환값을 확인하고, 오류가 난 반복은 따로 기록한다. 프레임 한 장의 전체 시간을 재려면 입력을 준비하기 전에 `std::chrono::steady_clock`으로 시작 시각을 읽고, 결과 복사와 필요한 동기화를 마쳐 CPU가 결과를 사용할 수 있을 때 끝 시각을 읽는다. [CUDA 타이밍 가이드](https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html#using-cuda-gpu-timers).

## 비교 절차

전력 모드는 보드와 Jetson Linux 버전에 맞는 지원 목록에서 고른다. 모드 변경에 재부팅이 필요한 경우 부팅 후 다시 확인한다. [Jetson Orin 전력 관리](https://docs.nvidia.com/jetson/archives/r36.5/DeveloperGuide/SD/PlatformPowerAndPerformance/JetsonOrinNanoSeriesJetsonOrinNxSeriesAndJetsonAgxOrinSeries.html).

```bash
sudo nvpmodel -q
tegrastats --interval 500
```

1. 같은 보드와 바이너리, 입력으로 비교한다. 벡터 덧셈이라면 원소 수와 데이터 타입을 고정하고, 버퍼 할당은 커널 측정 구간 밖에서 한다.
2. 모드마다 비슷한 시작 온도에서 동일한 횟수만큼 워밍업한 뒤 반복 측정한다. 팬 설정과 백그라운드 부하도 맞춘다.
3. 커널과 전체 처리 시간의 중앙값 및 95백분위수(p95)를 따로 기록한다. 옆 터미널의 `tegrastats` 로그에서 GPU를 나타내는 `GR3D_FREQ`, 메모리 컨트롤러를 나타내는 `EMC_FREQ`, 온도를 함께 본다. [Tegrastats 출력 항목](https://docs.nvidia.com/jetson/archives/r36.5/DeveloperGuide/AT/JetsonLinuxDevelopmentTools/TegrastatsUtility.html).

커널 시간이 줄었는데 프레임당 처리 시간이 비슷하면 CPU 전처리와 결과 복사에 얼마나 걸리는지 확인한다. 반복 후반에만 느려진다면 느려진 시각을 로그의 온도와 클럭 변화에 맞춰 본다. 최종 전력 모드는 실제로 돌릴 추론 모델이나 영상 처리 코드로 비교해 고른다.

빌드 설정은 [Jetson CUDA 개발 환경과 CMake](/blog/jetson-cuda-development)에 정리했다.
