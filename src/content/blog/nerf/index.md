---
title: "NeRF (Neural Radiance Field)"
slug: "nerf"
date: "2026-12-02"
createdAt: "2026-12-02T10:17:34+09:00"
category: "Reconstruction"
tags:
  - NeRF
  - Novel View Synthesis
  - Volume Rendering
  - Camera Pose
summary: "카메라를 옮기면 잎 사이로 보이는 배경이 달라진다. NeRF가 같은 화분을 새로운 각도에서 그리는 과정을 픽셀 하나로 계산해 본다."
updated: "2026-12-20"
---

화분 앞에서 카메라를 옆으로 조금 옮기면 잎 사이로 보이던 벽이 가려지고, 다른 틈으로는 창틀이 드러난다. 왼쪽과 오른쪽에서 찍어 둔 사진 두 장을 반씩 섞으면 중간에서 본 풍경이 나올까? 대개는 잎의 윤곽만 두 겹으로 남는다. 앞에 있는 잎과 멀리 있는 벽이 화면에서 움직이는 폭이 다르기 때문이다.

**NeRF**(Neural Radiance Field)는 여러 위치에서 찍은 사진으로 장면의 색과 공간이 가려지는 정도를 학습한다. 그리고 카메라를 놓지 않았던 위치에서 각 픽셀에 무엇이 보일지 계산한다. [원 논문][nerf-paper] · [저자들의 시점 이동 영상][nerf-demo]

아래는 논문의 실제 촬영 장면이다. 첫 줄의 확대 사진에서 잎 가장자리와 그 사이로 보이는 배경을 보자. 카메라가 움직여도 이 얇은 틈을 남기려면 한 픽셀에 도달하는 색이 어디에서 왔는지 구분해야 한다.

<figure class="post-figure">

![실제로 촬영한 Fern, T-Rex, Orchid 장면. 실제 테스트 사진과 NeRF, LLFF, SRN의 확대 결과를 나란히 비교한다.](./nerf-real-results.webp)

<figcaption>확대 열은 실제 테스트 사진, NeRF, LLFF, SRN 순이다. Fern에서는 잎 사이 배경, T-Rex에서는 갈비뼈와 뒤쪽 난간의 분리를 비교할 수 있다. <a href="https://www.cs.jhu.edu/~misha/ReadingSeminar/Papers/Mildenhall21.pdf#page=6">Mildenhall 외, Communications of the ACM, 그림 6</a>. 게재판 PDF에서 도판만 추출. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

## 픽셀 하나에서 출발하기

[Structure from Motion][sfm-blog]에서는 여러 사진에서 같은 지점을 찾아 카메라가 어디에 있었는지 구했다. 이제는 그 위치를 안다고 하자. 카메라 중심에서 사진 속 특정 픽셀을 지나 장면 쪽으로 선을 그으면 그 픽셀에 보일 수 있는 위치들이 한 줄로 놓인다. 이 선이 **광선**이다.

픽셀에서 광선 방향을 구할 때는 렌즈의 초점거리와 주점을 쓴다. 카메라가 어느 쪽을 보고 있었는지까지 반영하면 서로 다른 사진에서 출발한 광선을 같은 3D 공간에 놓을 수 있다.

원본 NeRF는 광선 위 여러 지점에서 신경망에 두 가지를 묻는다. 그 자리를 통과할 때 뒤가 얼마나 가려지는가. 그 자리를 이 방향에서 보면 어떤 색인가.

<figure class="post-figure">

![NeRF 원 논문의 도식. 광선 위 샘플의 위치와 방향을 신경망에 넣어 색과 밀도를 얻고, 색을 합성해 촬영 영상과 비교한다.](./nerf-rendering.webp)

<figcaption>광선의 샘플 좌표와 방향이 왼쪽에서 들어온다. 가운데는 신경망이 예측한 밀도·색과 광선에 따른 밀도의 변화, 오른쪽은 합성한 픽셀과 실제 픽셀의 차이를 보여준다. <a href="https://www.cs.jhu.edu/~misha/ReadingSeminar/Papers/Mildenhall21.pdf#page=2">Mildenhall 외, Communications of the ACM, 그림 2</a>. 게재판 PDF에서 도판만 추출. <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

왼쪽에 들어가는 값은 위치 세 좌표와 방향을 나타내는 두 각도다. 가운데 신경망은 위치로부터 밀도 `σ`와 특징 벡터를 계산한다. 색을 구할 때만 여기에 관측 방향을 더한다. 카메라를 옮기면 반짝이는 잎의 하이라이트는 움직여도 잎의 위치는 그대로여야 하기 때문이다. [논문 3절][nerf-field]

## 잎 사이의 초록과 뒤쪽 벽 섞기

한 광선을 따라 가까운 구간부터 살핀다. 구간의 밀도가 `σ`, 통과하는 길이가 `Δ`라면 그 구간의 불투명도는 `α = 1 − exp(−σΔ)`다. 같은 밀도라도 통과하는 길이가 두 배로 늘면 뒤가 더 가려진다. 예를 들어 `σ = 4 m⁻¹`일 때 길이가 10 cm면 불투명도는 약 0.33, 20 cm면 약 0.55다. [볼륨 렌더링 식][nerf-render]

계산을 단순하게 하려고 앞쪽 구간의 불투명도를 0.6, 뒤쪽을 0.5로 잡아 보자. 앞쪽에서 이미 60%를 차지했다. 그 뒤 구간이 채울 수 있는 건 남은 40%의 절반이다.

| 광선 위의 구간 | 그 구간까지 남은 비율 | 최종 색에 들어가는 비율 |
| --- | ---: | ---: |
| 앞쪽 잎 | 1.0 | 1.0 × 0.6 = 0.6 |
| 뒤쪽 잎 | 0.4 | 0.4 × 0.5 = 0.2 |
| 배경 벽 | 0.2 | 0.2 |

세 색을 각각 60%, 20%, 20%씩 더하면 한 픽셀의 색이 된다. 카메라를 조금 옮겨 앞쪽 잎을 비켜 가면 같은 계산에서 뒤쪽 잎과 벽의 몫이 커진다.

## 사진에는 최종 색밖에 없는데

학습할 때 아는 값은 사진에 찍힌 RGB다. 그 픽셀 앞에 잎이 몇 장 있었는지, 각 잎이 몇 m 떨어졌는지까지 적혀 있지는 않다. 한 방향에서 색만 맞추려면 앞의 잎과 뒤쪽 벽을 한 평면에 그려 넣어도 된다. 옆에서 찍은 사진까지 맞춰야 하는 순간 그 방법은 통하지 않는다. 잎에 가려지는 배경이 달라져야 하기 때문이다.

학습할 때는 여러 사진에서 픽셀을 뽑고 위 계산으로 얻은 색과 원본 RGB의 차이를 줄인다. 모든 사진이 한 장면의 밀도와 색 함수를 공유한다. 원 논문은 먼저 광선 위 64곳을 살피고, 색에 기여하는 구간에 128곳을 더 뽑았다. 빈 공간보다 잎 표면 근처를 자세히 보는 셈이다. 가는 잎맥처럼 빠르게 변하는 패턴을 표현하기 위해 좌표도 여러 주파수의 사인과 코사인 값으로 바꿔 넣었다. [위치 인코딩과 표본 추출][nerf-training]

## 잘 그린 사진을 어떻게 판단할까

촬영한 사진 일부를 학습에서 빼 둔 뒤, 그 카메라 위치에서 영상을 합성한다. 원본과 번갈아 보면 잎 끝이 번졌는지, 배경이 잎에 붙어 따라오는지 확인할 수 있다. 학습에 쓴 두 위치 사이와 촬영 경로에서 멀리 떨어진 위치를 구분해 두면 어느 범위까지 시점을 옮겨도 되는지 알기 쉽다.

원 논문의 전방 촬영 실사 데이터에서 NeRF의 평균 PSNR은 26.50 dB였다. 픽셀 차이를 보는 PSNR에서는 NeRF가 LLFF보다 높았지만, 신경망이 추출한 특징의 차이를 보는 LPIPS에서는 LLFF 쪽 오차가 더 작았다. [논문 표 1][nerf-table]

처음 화분 사진으로 돌아가 보자. 눈으로 보기에 잎의 윤곽이 정확해도 잎까지의 거리가 맞는지는 별도 문제다. 크기를 재거나 로봇이 지나갈 공간을 확인하려면 기준 깊이나 라이다 점군과 직접 대조해야 한다. [Nerfstudio 형상 내보내기][export]

## 내 사진으로 확인하기

Nerfstudio가 설치된 환경에서 이미지 폴더를 준비한다. 예시는 COLMAP으로 카메라 자세를 추정한 뒤 **Nerfacto**로 학습한다. Nerfacto는 실내·실외 촬영 데이터를 위한 Nerfstudio의 NeRF 계열 구현이다. [Nerfstudio 입력 안내][data] · [Nerfacto 구성][nerfacto]

```bash
ns-process-data images --data ./photos --output-dir ./nerf-data
ns-train nerfacto --data ./nerf-data
```

처리가 끝나면 `transforms.json`에 사진별 카메라 자세가 남는다. 뷰어에서 카메라가 모인 위치와 방향을 먼저 본다. 직접 변환하는 경우 [Nerfstudio의 좌표축][conventions]과 COLMAP의 좌표축이 다르다는 점에 주의한다.

이제 [뷰어][nerf-start]에서 카메라를 잎 앞으로 옮겨 보자. 가는 무늬가 확대할 때마다 깜빡인다면 픽셀 한 개가 차지하는 면적을 다룬 [Mip-NeRF][mip]와 [Zip-NeRF][zipnerf]의 비교 영상을 참고할 만하다. 같은 사진과 카메라 위치를 가지고 공간의 작은 타원체를 화면에 직접 그리는 방법은 [3D Gaussian Splatting][gs-blog]에서 살펴본다.

[nerf-paper]: https://arxiv.org/abs/2003.08934
[nerf-demo]: https://www.matthewtancik.com/nerf
[nerf-field]: https://arxiv.org/html/2003.08934#S3
[nerf-render]: https://arxiv.org/html/2003.08934#S4
[nerf-training]: https://arxiv.org/html/2003.08934#S5
[nerf-table]: https://arxiv.org/html/2003.08934#S6.T1
[data]: https://docs.nerf.studio/quickstart/custom_dataset.html
[conventions]: https://docs.nerf.studio/quickstart/data_conventions.html
[nerf-start]: https://docs.nerf.studio/quickstart/first_nerf.html
[export]: https://docs.nerf.studio/quickstart/export_geometry.html
[nerfacto]: https://docs.nerf.studio/nerfology/methods/nerfacto.html
[mip]: https://jonbarron.info/mipnerf/
[zipnerf]: https://jonbarron.info/zipnerf/
[sfm-blog]: https://yoojuno.github.io/blog/structure-from-motion/
[gs-blog]: https://yoojuno.github.io/blog/gaussian-splatting/
