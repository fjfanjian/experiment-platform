#!/usr/bin/env bash
# expq 队列功能测试脚本
# 验证：conda 环境激活、GPU 可见性、工作目录、输出捕获
set -euo pipefail

echo "=========================================="
echo " 实验队列测试"
echo "=========================================="
echo ""
echo "主机名: $(hostname)"
echo "当前用户: $(whoami)"
echo "工作目录: $(pwd)"
echo ""

# Conda 环境信息
echo "[1] Conda 环境检查"
echo "    CONDA_DEFAULT_ENV: ${CONDA_DEFAULT_ENV:-未设置}"
echo "    Python: $(which python)"
echo "    Python版本: $(python --version 2>&1)"
echo ""

# GPU 检查
echo "[2] GPU 检查"
if command -v nvidia-smi &>/dev/null; then
    nvidia-smi --query-gpu=name,memory.total --format=csv,noheader 2>&1 || echo "    nvidia-smi 查询失败"
else
    echo "    nvidia-smi 不可用"
fi
echo ""

# PyTorch GPU 检测 (如安装了torch)
echo "[3] PyTorch/TensorFlow 检测"
python -c "
import sys
try:
    import torch
    print(f'    PyTorch版本: {torch.__version__}')
    print(f'    CUDA可用: {torch.cuda.is_available()}')
    if torch.cuda.is_available():
        print(f'    CUDA版本: {torch.version.cuda}')
        print(f'    GPU数量: {torch.cuda.device_count()}')
except ImportError:
    print('    PyTorch 未安装')
" 2>&1 || true
echo ""

# 模拟训练步骤（简单循环）
echo "[4] 模拟训练循环"
for i in 1 2 3 4 5; do
    echo "    Epoch $i/5 - $(date +%H:%M:%S)"
    sleep 0.5
done
echo "    训练完成!"
echo ""

echo "[5] 输出文件"
OUTPUT_FILE="expq_test_result.txt"
echo "测试时间: $(date)" > "$OUTPUT_FILE"
echo "主机: $(hostname)" >> "$OUTPUT_FILE"
echo "Conda环境: ${CONDA_DEFAULT_ENV:-未设置}" >> "$OUTPUT_FILE"
echo "测试完成" >> "$OUTPUT_FILE"
echo "    已生成: $(pwd)/$OUTPUT_FILE"
cat "$OUTPUT_FILE"
echo ""

echo "=========================================="
echo " 测试成功完成"
echo "=========================================="
